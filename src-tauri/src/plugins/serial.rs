use super::{device::Transport, offline, Result};
use mijia_plugin_contract::{
    package::Direction,
    serial::Serial,
};
use std::{collections::BTreeSet, time::Instant};
use tokio_util::sync::CancellationToken;

#[derive(Clone, Debug, Eq, PartialEq)]
pub(super) struct Port {
    pub id: String,
    pub vendor_id: u16,
    pub product_id: u16,
}

impl Port {
    pub fn matches(&self, profile: &Serial) -> bool {
        (self.vendor_id, self.product_id) == (profile.vendor_id, profile.product_id)
    }
}

pub(super) use platform::{enumerate, Native};

mod platform {
    use super::*;

    pub(in crate::plugins) async fn enumerate(
        _: BTreeSet<(u16, u16)>,
        _: &CancellationToken,
    ) -> Vec<Port> {
        Vec::new()
    }

    pub(in crate::plugins) struct Native;

    impl Native {
        pub fn open(_: &Port, _: &Serial, _: Instant, _: &CancellationToken) -> Result<Self> {
            Err(offline())
        }
    }

    impl Transport for Native {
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
}
