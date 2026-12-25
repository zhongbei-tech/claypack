"""Read local AdMob settings only for production builds."""
from pathlib import Path
import json, re, sys

platform, stage = sys.argv[1:]
if stage in ('debug','sim','xcode'):
    app, reward = {
        'android': ('ca-app-pub-3940256099942544~3347511713','ca-app-pub-3940256099942544/5224354917'),
        'ios': ('ca-app-pub-3940256099942544~1458002511','ca-app-pub-3940256099942544/1712485313')
    }[platform]
else:
    path = Path(__file__).resolve().parents[1]/'firebase/admob.local.json'
    if not path.is_file():
        sys.exit('Missing local AdMob configuration for release')
    config = json.loads(path.read_text())[platform]
    app, reward = config['app'], config['reward']
    if not (re.fullmatch(r'ca-app-pub-\d{16}~\d{10}',app) and
            re.fullmatch(r'ca-app-pub-\d{16}/\d{10}',reward) and
            app.split('~')[0]==reward.split('/')[0] and '3940256099942544' not in app):
        sys.exit('Invalid production AdMob settings')
print(app, reward)
