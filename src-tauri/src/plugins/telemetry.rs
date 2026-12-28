use mijia_plugin_contract::{
    automation::{HostInfo, Metric, Sample},
    package::Control,
};
use std::collections::BTreeMap;
use tokio_util::sync::CancellationToken;

type Readings = BTreeMap<Metric, Sample>;

pub(super) fn snapshot(metrics: &[Metric]) -> BTreeMap<Metric, Sample> {
    let _ = metrics;
    BTreeMap::new()
}

pub(super) fn host_info(info: HostInfo) -> Option<String> {
    let _ = info;
    None
}

pub(super) async fn detail_host_info(info: HostInfo, cancel: &CancellationToken) -> Option<String> {
    let _ = (info, cancel);
    None
}

pub(super) struct Lease;

impl Lease {
    pub(super) fn new(_: &[Metric], _: &CancellationToken) -> Self { Self }
    pub(super) async fn wait_for_first(&self, _: &CancellationToken) {}
    pub(super) fn snapshot(&self) -> Readings { Readings::new() }
}

pub(super) fn control_value(control: &Control) -> Option<serde_json::Value> {
    if let Some(metric) = control.metric {
        return snapshot(&[metric]).remove(&metric).map(|reading| reading.value.into());
    }
    host_info(control.host_info?).map(Into::into)
}
