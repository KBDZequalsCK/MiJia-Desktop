#!/usr/bin/env bash
# One-time local code signing identity: a stable signature lets macOS keep the
# keychain authorizations that an ad-hoc signed build loses on every access.
set -euo pipefail
IDENTITY="Mijia Desktop Local Signing"
DIR="$HOME/Library/Application Support/mijia-desktop-signing"
KEYCHAIN="$HOME/Library/Keychains/login.keychain-db"

if security find-identity -v -p codesigning 2>/dev/null | grep -q "$IDENTITY"; then
  echo "signing identity already present: $IDENTITY"
  exit 0
fi

mkdir -p "$DIR"
chmod 700 "$DIR"
cat > "$DIR/openssl.cnf" <<'EOF'
[req]
distinguished_name = dn
x509_extensions = ext
prompt = no
[dn]
CN = Mijia Desktop Local Signing
[ext]
basicConstraints = critical,CA:false
keyUsage = critical,digitalSignature
extendedKeyUsage = critical,codeSigning
EOF

openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -sha256 \
  -keyout "$DIR/key.pem" -out "$DIR/cert.pem" -config "$DIR/openssl.cnf"
openssl pkcs12 -export -inkey "$DIR/key.pem" -in "$DIR/cert.pem" \
  -name "$IDENTITY" -out "$DIR/identity.p12" -passout pass:mijia \
  -macalg sha1 -certpbe PBE-SHA1-3DES -keypbe PBE-SHA1-3DES
security import "$DIR/identity.p12" -k "$KEYCHAIN" -P mijia -A -T /usr/bin/codesign
rm -f "$DIR/identity.p12"
# A certificate must be trusted for code signing before codesign accepts it.
security add-trusted-cert -p codeSign -k "$KEYCHAIN" "$DIR/cert.pem"

security find-identity -v -p codesigning | grep "$IDENTITY"
echo "created signing identity: $IDENTITY"
