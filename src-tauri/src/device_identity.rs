pub(crate) const PERIPHERAL_CARD_PREFIX: &str = "@peripheral:";

/// Names and rooms may change; physical routing identities must not be silently rebound.
pub fn device_fingerprint(device: &crate::models::Device) -> String {
    crate::mcp_core::fingerprint(&(
        &device.did,
        &device.model,
        &device.spec_type,
        device.control_did(),
        device.control_service_id,
        device.split_route.as_ref().map(|route| route.service_iid),
        &device.group_members,
    ))
}
