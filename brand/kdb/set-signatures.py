# One-off: sets the KDB staff Gmail signatures (logo mark on the left + text block). Run in Google Cloud Shell as mike@kdbla.com:
#   curl -s https://buildflowaihq.github.io/brand/kdb/set-signatures.py | python3 - check     (reads only)
#   curl -s https://buildflowaihq.github.io/brand/kdb/set-signatures.py | python3 - set       (writes the signatures)
# Uses the BuildFlowAI signing service account with domain-wide delegation limited to gmail.settings.basic. No keys: the JWT is signed by IAM.
import json, time, sys, subprocess, urllib.request, urllib.parse
SA = 'buildflowai-signatures@kdb-brain-copy.iam.gserviceaccount.com'
tok = subprocess.check_output(['gcloud', 'auth', 'print-access-token']).decode().strip()
def call(url, body=None, h=None, form=False, method=None):
    data = None
    if body is not None: data = urllib.parse.urlencode(body).encode() if form else json.dumps(body).encode()
    hh = {'Content-Type': 'application/x-www-form-urlencoded' if form else 'application/json'}; hh.update(h or {})
    r = urllib.request.Request(url, data=data, headers=hh, method=method)
    try: return json.load(urllib.request.urlopen(r))
    except urllib.error.HTTPError as e: return {'err': e.code, 'body': e.read().decode()[:200]}
def access(sub):
    n = int(time.time())
    c = {'iss': SA, 'sub': sub, 'scope': 'https://www.googleapis.com/auth/gmail.settings.basic', 'aud': 'https://oauth2.googleapis.com/token', 'iat': n, 'exp': n + 3000}
    s = call('https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/' + SA + ':signJwt', {'payload': json.dumps(c)}, {'Authorization': 'Bearer ' + tok})
    if 'signedJwt' not in s: return None, s
    t = call('https://oauth2.googleapis.com/token', {'grant_type': 'urn:ietf:params:oauth:grant-type:jwt-bearer', 'assertion': s['signedJwt']}, {}, True)
    return t.get('access_token'), t
PEOPLE = [('kyle@kdbla.com', 'Kyle Kovacs', 'Founder, Lead Builder', '818.231.9551'), ('mary@kdbla.com', 'Mary Kovacs', 'Founder, Lead Designer', '818.445.3268'), ('sam@kdbla.com', 'Sam Swisher', 'Business Development Manager', '310.721.4437'), ('julio@kdbla.com', 'Julio Hernandez', 'Project Manager', '310.340.9164')]
def html(n, t, p):
    return ('<table cellpadding="0" cellspacing="0" border="0" style="font-family:Arial,Helvetica,sans-serif;border-collapse:collapse"><tr><td style="vertical-align:middle;padding:0 14px 0 0"><img src="https://buildflowaihq.github.io/brand/kdb/email-mark.png" height="84" alt="KDB"></td>'
            '<td style="vertical-align:middle;padding:0 0 0 14px;border-left:2px solid #00280F;line-height:1.45"><div style="font-size:15px;font-weight:bold;color:#00280F">' + n + '</div><div style="font-size:13px;color:#333">' + t + '</div>'
            '<div style="font-size:13px;font-weight:bold;color:#00280F">Kovacs Design Build</div><div style="font-size:13px;color:#333">' + p + '</div><div style="font-size:12px;color:#5f6368">CSLB 1088610 &middot; Los Angeles</div>'
            '<div style="font-size:12px"><a href="https://kdbla.com" style="color:#00280F">kdbla.com</a></div></td></tr></table>')
mode = sys.argv[1] if len(sys.argv) > 1 else 'check'
for e, n, t, p in PEOPLE:
    a, r = access(e)
    if not a: print(e, 'NO TOKEN', str(r)[:200]); continue
    h = {'Authorization': 'Bearer ' + a}; u = 'https://gmail.googleapis.com/gmail/v1/users/me/settings/sendAs/' + e
    cur = call(u, None, h)
    print(e, 'current signature chars:', len(cur.get('signature', '')) if 'err' not in cur else cur)
    if mode == 'set' and 'err' not in cur: print(e, 'set ->', 'ok' if 'err' not in call(u, {'signature': html(n, t, p)}, h, method='PATCH') else 'FAILED')
