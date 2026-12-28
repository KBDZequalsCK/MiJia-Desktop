use tokio_util::sync::CancellationToken;

#[derive(Clone)]
pub(super) struct Peripheral {
    pub id: String,
    pub name: String,
    pub connected: bool,
    pub battery: Option<u8>,
    pub low_energy: bool,
    pub paired: bool,
}

pub(super) async fn enumerate(_: &CancellationToken, _: bool) -> Vec<Peripheral> {
    Vec::new()
}

pub(super) async fn battery(device: &Peripheral, _: &CancellationToken) -> Option<u8> {
    device.battery
}
