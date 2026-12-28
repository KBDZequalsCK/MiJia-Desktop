use super::{
    bluetooth::Peripheral,
    device::{cancelled, offline, Transport},
    package::Direction,
    Result,
};
use mijia_plugin_contract::gatt::Gatt;
use std::{
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
    time::{Duration, Instant},
};
use tokio_util::sync::CancellationToken;

const SESSION_IDLE: Duration = Duration::from_secs(12);

#[derive(Default)]
pub(super) struct Connection {
    session: Mutex<Option<(Instant, Native)>>,
    expiring: AtomicBool,
}

impl Connection {
    pub fn run<T>(
        self: &Arc<Self>,
        device: &Peripheral,
        profile: &Gatt,
        cancel: &CancellationToken,
        task: impl FnOnce(&mut Native) -> Result<T>,
    ) -> Result<T> {
        let mut slot = self.session.lock().map_err(|_| offline())?;
        if cancel.is_cancelled() {
            return Err(cancelled());
        }
        if slot
            .as_ref()
            .is_some_and(|(used, _)| used.elapsed() >= SESSION_IDLE)
        {
            *slot = None;
        }
        if slot.is_none() {
            let native = Native::open(device, profile, cancel)?;
            *slot = Some((Instant::now(), native));
            self.expire();
        }
        let (used, native) = slot.as_mut().ok_or_else(offline)?;
        *used = Instant::now();
        let result = task(native);
        let drop_session = result.is_err();
        if drop_session || cancel.is_cancelled() {
            *slot = None;
        } else if let Some((used, _)) = slot.as_mut() {
            *used = Instant::now();
        }
        result
    }

    fn expire(self: &Arc<Self>) {
        if self.expiring.swap(true, Ordering::AcqRel) {
            return;
        }
        let connection = Arc::downgrade(self);
        tokio::spawn(async move {
            let mut pause = SESSION_IDLE;
            loop {
                tokio::time::sleep(pause).await;
                let Some(connection) = connection.upgrade() else {
                    return;
                };
                if let Ok(mut slot) = connection.session.try_lock() {
                    let Some((used, _)) = slot.as_ref() else {
                        connection.expiring.store(false, Ordering::Release);
                        return;
                    };
                    pause = SESSION_IDLE.saturating_sub(used.elapsed());
                    if pause.is_zero() {
                        *slot = None;
                        connection.expiring.store(false, Ordering::Release);
                        return;
                    }
                } else {
                    pause = Duration::from_secs(1);
                };
            }
        });
    }
}

pub(super) struct Native;

impl Native {
    pub fn open(_: &Peripheral, _: &Gatt, _: &CancellationToken) -> Result<Self> {
        Err(offline())
    }

    pub async fn supports(_: &Peripheral, _: &Gatt, _: &CancellationToken) -> bool {
        false
    }
}

impl Transport for Native {
    fn is_gatt(&self) -> bool {
        true
    }

    fn exchange(
        &mut self,
        _: Direction,
        _: u8,
        _: usize,
        _: &[u8],
        _: Instant,
        _: &CancellationToken,
    ) -> Result<Vec<u8>> {
        Err(offline())
    }
}
