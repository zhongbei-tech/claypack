"""Generate manifest placeholders. Real IDs stay outside tracked templates."""
import re, sys
from pathlib import Path
manifest = Path(sys.argv[1])
src, count = re.subn(r'(android:name="com.google.android.gms.ads.APPLICATION_ID"\s+android:value=")[^"]+',r'\g<1>${neAdsApp}',manifest.read_text())
if count != 1:
    sys.exit('Expected exactly one AdMob application entry')
manifest.write_text(src)
gradle = manifest.parent/'build.gradle'
src = gradle.read_text()
if '// NE rewarded' not in src:
    gradle.write_text(src.rstrip()+"""
// NE rewarded
android.defaultConfig {
    manifestPlaceholders.neAdsApp = System.getenv('NE_ADS_APP') ?: 'ca-app-pub-3940256099942544~3347511713'
    resValue 'string', 'ne_reward', System.getenv('NE_ADS_REWARD') ?: 'ca-app-pub-3940256099942544/5224354917'
}
""")
