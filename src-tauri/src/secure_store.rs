//! Application secrets use the OS credential store, except on macOS where a
//! self-signed build cannot keep a Keychain authorization: every read prompts.
//! There the secrets are owner-only files in the application data directory.
#[cfg(target_os = "macos")]
mod platform {
    use sha2::{Digest, Sha256};
    use std::io::ErrorKind;
    use std::path::PathBuf;
    use zeroize::Zeroizing;

    #[derive(Debug)]
    pub enum Error {
        NoEntry,
        Failed,
    }
    impl std::fmt::Display for Error {
        fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
            formatter.write_str(match self {
                Self::NoEntry => "no entry",
                Self::Failed => "secret storage failed",
            })
        }
    }

    pub struct Entry {
        path: PathBuf,
    }
    impl Entry {
        pub fn new(service: &str, account: &str) -> Result<Self, Error> {
            let directory = crate::app_settings::directory()
                .map_err(|_| Error::Failed)?
                .join("secrets");
            std::fs::create_dir_all(&directory).map_err(|_| Error::Failed)?;
            let digest = Sha256::new()
                .chain_update(service.as_bytes())
                .chain_update([0u8])
                .chain_update(account.as_bytes())
                .finalize();
            Ok(Self {
                path: directory.join(format!("{digest:x}")),
            })
        }
        pub fn get_password(&self) -> Result<String, Error> {
            String::from_utf8(self.get_secret()?.to_vec()).map_err(|_| Error::Failed)
        }
        pub fn set_password(&self, value: &str) -> Result<(), Error> {
            self.set_secret(value.as_bytes())
        }
        pub fn get_secret(&self) -> Result<Zeroizing<Vec<u8>>, Error> {
            match std::fs::read(&self.path) {
                Ok(bytes) => Ok(Zeroizing::new(bytes)),
                Err(error) if error.kind() == ErrorKind::NotFound => Err(Error::NoEntry),
                Err(_) => Err(Error::Failed),
            }
        }
        pub fn set_secret(&self, value: &[u8]) -> Result<(), Error> {
            crate::app_settings::atomic_write(&self.path, value).map_err(|_| Error::Failed)?;
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                std::fs::set_permissions(&self.path, std::fs::Permissions::from_mode(0o600))
                    .map_err(|_| Error::Failed)?;
            }
            Ok(())
        }
        pub fn delete_credential(&self) -> Result<(), Error> {
            match std::fs::remove_file(&self.path) {
                Ok(()) => Ok(()),
                Err(error) if error.kind() == ErrorKind::NotFound => Err(Error::NoEntry),
                Err(_) => Err(Error::Failed),
            }
        }
    }
}

#[cfg(target_os = "macos")]
pub(crate) use platform::{Entry, Error};
#[cfg(not(target_os = "macos"))]
pub(crate) use keyring::{Entry, Error};
