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
# One source of truth: team.json (generated copy of the brand registry team section in the engine repo). Edit them in the brand registry, never here.
STAFF = json.load(urllib.request.urlopen('https://buildflowaihq.github.io/brand/kdb/team.json'))
PEOPLE = [(p['emails'][0], p['name'], p['title'], p['phone']) for p in STAFF['people'] if p.get('gmail')]
GMAIL = {p['emails'][0]: p['gmail'] for p in STAFF['people'] if p.get('gmail')}
def html(n, t, p):
    return ('<table cellpadding="0" cellspacing="0" border="0" style="font-family:Arial,Helvetica,sans-serif;border-collapse:collapse"><tr><td style="vertical-align:middle;padding:0 14px 0 0"><img src="https://buildflowaihq.github.io/brand/kdb/email-mark.png" height="84" alt="KDB"></td>'
            '<td style="vertical-align:middle;padding:0 0 0 14px;border-left:2px solid #00280F;line-height:1.45"><div style="font-size:15px;font-weight:bold;color:#00280F">' + n + '</div><div style="font-size:13px;color:#333">' + t + '</div>'
            '<div style="font-size:13px;font-weight:bold;color:#00280F">Kovacs Design Build</div><div style="font-size:13px;color:#333">' + p + '</div><div style="font-size:12px;color:#5f6368">CSLB B 1088610 &middot; Los Angeles</div>'
            '<div style="font-size:12px"><a href="https://kdbla.com" style="color:#00280F">kdbla.com</a></div></td></tr></table>')
mode = sys.argv[1] if len(sys.argv) > 1 else 'check'
# Mary's mailbox is mary@aramyankovacsdesign.com with mary@kdbla.com as an alias: sign in as the primary and set every send-as address she has.
ONLY = sys.argv[2:] 
for e, n, t, p in PEOPLE:
    if ONLY and e not in ONLY: continue
    sub = GMAIL.get(e, e)
    a, r = access(sub)
    if not a: print(e, 'NO TOKEN', str(r)[:200]); continue
    h = {'Authorization': 'Bearer ' + a}; base = 'https://gmail.googleapis.com/gmail/v1/users/me/settings/sendAs'
    lst = call(base, None, h)
    for x in lst.get('sendAs', []):
        ad = x.get('sendAsEmail', ''); u = base + '/' + ad
        print(sub, 'send-as', ad, 'current signature chars:', len(x.get('signature', '')))
        if mode == 'set' and ad in (e, sub): print(ad, 'set ->', 'ok' if 'err' not in call(u, {'signature': html(n, t, p)}, h, method='PATCH') else 'FAILED')
    if 'sendAs' not in lst: print(sub, 'LIST FAILED', str(lst)[:200])
