#!/usr/bin/env python3
"""Generate a VAPID key pair for Web Push using only openssl + the standard library."""
import base64, subprocess, tempfile, os
with tempfile.TemporaryDirectory() as d:
    pem = os.path.join(d, 'k.pem')
    subprocess.check_call(['openssl', 'ecparam', '-name', 'prime256v1', '-genkey', '-noout', '-out', pem])
    der = subprocess.check_output(['openssl', 'ec', '-in', pem, '-outform', 'DER'], stderr=subprocess.DEVNULL)
b = lambda x: base64.urlsafe_b64encode(x).decode().rstrip('=')
print('VAPID_PUBLIC_KEY  =', b(der[-65:]), '  (put in js/config.js and as a GitHub secret)')
print('VAPID_PRIVATE_KEY =', b(der[7:39]), '  (GitHub secret only, never commit)')
