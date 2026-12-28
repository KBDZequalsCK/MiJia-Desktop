use super::{
    device::{offline, Transport},
    package::{Direction, Operation},
    AppError, Result,
};
pub(super) use mijia_plugin_contract::system::Identity;
use mijia_plugin_contract::system::{Channel, InlineRule, System, WmiClass};
use serde::Serialize;
use serde_json::Value;
use std::{collections::BTreeSet, time::Instant};
use tokio_util::sync::CancellationToken;

type Target = ();

pub(super) fn broker_targets(system: &System, identity: &Identity) -> Vec<Target> {
    let _ = (system, identity);
    Vec::new()
}

pub(super) async fn connect_broker(
    targets: Vec<Target>,
    digest: String,
    model: String,
    package: Vec<u8>,
    cancel: &CancellationToken,
) -> Result<Broker> {
    let _ = (targets, digest, model, package, cancel);
    Err(operating_system())
}

pub(super) type Broker = ();

pub(super) fn revoke(broker: Option<Broker>) {
    let _ = broker;
}

fn denied() -> AppError {
    AppError::new("pluginSystemDenied", "系统硬件操作超出声明范围。", false)
}

fn operating_system() -> AppError {
    AppError::new("pluginSystemUnavailable", "当前系统操作暂不可用。", false)
}

#[derive(Serialize)]
pub(super) struct ControlAccess {
    read: BTreeSet<String>,
    write: BTreeSet<String>,
    authorize: BTreeSet<String>,
}

impl ControlAccess {
    pub(super) fn for_model(
        profile: &System,
        model: &super::package::Model,
        identity: &Identity,
    ) -> Self {
        let mut access = Self {
            read: model
                .controls
                .iter()
                .filter(|control| control.is_host_reading())
                .map(|control| control.id.clone())
                .collect(),
            write: BTreeSet::new(),
            authorize: BTreeSet::new(),
        };
        for (id, channel) in &profile.channels {
            let Some(rule) = profile
                .operations
                .get(id)
                .filter(|rule| rule.matches(channel) && rule.valid())
            else {
                continue;
            };
            if (rule.needs_gpu() && rule.gpu_device(&identity.gpu_devices).is_none())
                || (rule.uses_wmi_broker() && !profile.matches(identity))
            {
                continue;
            }
            if channel.operation == Operation::Write
                && (rule.broker_write() || matches!(rule, InlineRule::WmiMethod { .. }))
            {
                access.authorize.insert(channel.control.clone());
            }
            match channel.operation {
                Operation::Read => access.read.insert(channel.control.clone()),
                Operation::Write => access.write.insert(channel.control.clone()),
            };
        }
        access
    }
}

pub(super) struct Native(pub System, pub Option<Broker>, pub Identity);

impl Transport for Native {
    fn is_system(&self) -> bool {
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
        Err(denied())
    }

    fn system(
        &mut self,
        name: &str,
        binding: &Channel,
        value: &Value,
        deadline: Instant,
        cancel: &CancellationToken,
    ) -> Result<Value> {
        if cancel.is_cancelled() || Instant::now() >= deadline {
            return Err(offline());
        }
        let _ = (&self.1, &self.2);
        let rule = self
            .0
            .operations
            .get(name)
            .filter(|rule| rule.matches(binding))
            .ok_or_else(denied)?;
        match rule {
            InlineRule::GpuPower { .. }
            | InlineRule::GpuFan { .. }
            | InlineRule::ReadGpu { .. } => Err(operating_system()),
            InlineRule::ReadDisplayRates => native::read_display(),
            InlineRule::SetDisplayRate { rates } => {
                let rate = value
                    .as_i64()
                    .and_then(|n| i32::try_from(n).ok())
                    .filter(|rate| rates.contains(rate))
                    .ok_or_else(denied)?;
                native::set_display(rate)
            }
            InlineRule::ReadWmiInteger {
                namespace,
                class,
                property,
                filter: None,
            } => native::read_integer(namespace.name(), class, property)
                .map(Value::from)
                .ok_or_else(operating_system),
            InlineRule::WmiMethod { .. } | InlineRule::ReadWmiInteger { filter: Some(_), .. } => Err(operating_system()),
            InlineRule::DeviceIoctl { .. } => Err(operating_system()),
        }
    }
}

pub(super) fn identity(
    classes: BTreeSet<WmiClass>,
    cancel: &CancellationToken,
) -> Option<Identity> {
    native::identity(classes, cancel)
}

mod native {
    use super::*;
    pub(super) fn identity(_: BTreeSet<WmiClass>, _: &CancellationToken) -> Option<Identity> {
        None
    }
    pub(super) fn read_integer(_: &str, _: &str, _: &str) -> Option<i32> {
        None
    }
    pub(super) fn read_display() -> Result<Value> {
        Err(operating_system())
    }
    pub(super) fn set_display(_: i32) -> Result<Value> {
        Err(operating_system())
    }
}
