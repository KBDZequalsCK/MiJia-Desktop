//! Pure resource decisions, independently tested without native windows.
use serde::Serialize;

pub const VISIBLE_REFRESH_MS: u64 = 10_000;

pub(crate) fn monitor_background(shown: bool, minimized: bool, locked: bool) -> bool {
    !shown || minimized || locked
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResourceState {
    pub version: u32,
    pub revision: u64,
    pub visible: bool,
    pub refresh_ms: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub monitor_background: Option<bool>,
}

impl ResourceState {
    pub fn new(revision: u64, visible: bool) -> Self {
        Self {
            version: 1,
            revision,
            visible,
            refresh_ms: if visible { VISIBLE_REFRESH_MS } else { 0 },
            monitor_background: None,
        }
    }
}

/// A successful refresh advances the deadline. Reusing a cached inventory does not.
#[derive(Default)]
pub struct RefreshDeadline {
    pub last_success: Option<u64>,
    next_retry: u64,
    force: bool,
}

impl RefreshDeadline {
    pub fn due(&self, now: u64, visible: bool) -> bool {
        visible && now >= self.next_retry
            && (self.force
                || self.last_success.is_none_or(|at| {
                    now.saturating_sub(at) >= VISIBLE_REFRESH_MS
                }))
    }

    pub fn success(&mut self, now: u64) {
        self.last_success = Some(now);
        self.next_retry = 0;
        self.force = false;
    }

    pub fn wake(&mut self) {
        self.force = true;
    }

    pub fn failed(&mut self, now: u64, attempt: u32) {
        self.next_retry = now.saturating_add((2_000u64 << attempt.min(4)).min(30_000));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hidden_minimized_and_locked_views_pause_work() {
        for (shown, minimized, locked) in [(false, false, false), (true, true, false), (true, false, true)] {
            assert!(monitor_background(shown, minimized, locked));
            assert!(!ResourceState::new(1, false).visible);
        }
    }

    #[test]
    fn covered_polling_and_immediate_return() {
        let mut deadline = RefreshDeadline::default();
        assert!(!deadline.due(0, false));
        deadline.success(0);
        assert!(!deadline.due(119999, false));
        assert!(!deadline.due(120000, false));
        assert!(!deadline.due(9999, true));
        assert!(deadline.due(10000, true));
    }

    #[test]
    fn failure_backoff_is_not_success() {
        let mut deadline = RefreshDeadline::default();
        deadline.failed(0, 1);
        assert_eq!(deadline.last_success, None);
        assert!(!deadline.due(3999, true));
        assert!(deadline.due(4000, true));
    }

    #[test]
    fn returning_visible_does_not_relabel_old_data() {
        let mut deadline = RefreshDeadline::default();
        deadline.success(10);
        deadline.wake();
        assert_eq!(deadline.last_success, Some(10));
        assert!(deadline.due(20, true));
        deadline.failed(20, 1);
        assert!(!deadline.due(21, true));
    }
}
