# Rebase the built game from the site root "/" to "/Blackjack-Aresenal/". Only web-address wiring changes.
import sys, re, glob, os
d = sys.argv[1]; B = '/Blackjack-Aresenal'
n = 0
for f in [os.path.join(d, 'index.html')] + glob.glob(os.path.join(d, 'assets', '*.js')) + glob.glob(os.path.join(d, 'assets', '*.css')):
    s = open(f, encoding='utf-8', errors='surrogateescape').read(); o = s
    s = re.sub(r'(?<![\w/.-])/assets/', B + '/assets/', s)
    s = s.replace('serverUrl:``,appBaseUrl:xs}', 'serverUrl:`' + B + '`,appBaseUrl:`' + B + '`}')
    s = s.replace('j=function(e){return`/`+e}', 'j=function(e){return`' + B + '/`+e}')
    s = s.replace('e.update({basepath:``,', 'e.update({basepath:`' + B + '`,').replace('options.basepath??`/`', 'options.basepath??`' + B + '`')
    i = s.find('function ws(e){')
    if i >= 0:  # after signing in, go back into the game (not the site root)
        j = s.find('export{', i); s = s[:i] + s[i:j].replace('return`/`', 'return`' + B + '/`').replace('?`/`:', '?`' + B + '/`:') + s[j:]
    if s != o: open(f, 'w', encoding='utf-8', errors='surrogateescape').write(s); n += 1
# load the Ninebolt bridge first thing in the page, and serve the same page for deep links
ix = os.path.join(d, 'index.html'); h = open(ix, encoding='utf-8', errors='surrogateescape').read()
if 'nb-bridge.js' not in h: h = h.replace('<head>', '<head><script src="' + B + '/nb-bridge.js"></script>', 1)
open(ix, 'w', encoding='utf-8', errors='surrogateescape').write(h); open(os.path.join(d, '404.html'), 'w', encoding='utf-8', errors='surrogateescape').write(h)
print('rebased files:', n)
