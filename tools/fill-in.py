# Builds store/fill-in.html from store/LISTING.md, so the two always match.
import html, re, pathlib
root = pathlib.Path(__file__).parent.parent / 'store'
md = (root / 'LISTING.md').read_text()
def block(label):
    m = re.search(re.escape(label) + r'\**\s*\n+```\n(.*?)\n```', md, re.S); assert m, label; return m[1]
n = 0
def copy(title, text, note=''):
    global n; n += 1
    return f'<section><header><h3>{title}</h3><button type="button" data-for="t{n}" aria-label="Copy {title}">Copy</button></header>{f"<p>{note}</p>" if note else ""}<pre id="t{n}">{html.escape(text)}</pre></section>'
def do(title, body, extra=''): return f'<section class="do"><label><input type="checkbox"> <span><b>{title}</b><br>{body}</span></label>{extra}</section>'
pics = ''.join(f'<img src="{f}" alt="{f}">' for f in ['1-pictures.png', '2-quiet-dark.png', '3-metro.png', '4-night-sky.png', '5-paper.png'])
perms = ''.join(copy(p, block(p)) for p in ['tabs', 'webNavigation', 'storage', 'unlimitedStorage', 'sessions', 'favicon']) + copy('Host permission', block('Host permission (optional, all sites)'))
body = '<h2>Package</h2>' + do('Upload the package', 'Click <b>Add new item</b> and choose <code>warren-extension.zip</code> from the <code>warren-extension</code> folder.') \
 + '<h2>Store Listing</h2>' + copy('Description', block('**Description')) + do('Category and language', 'Choose <b>Workflow &amp; Planning</b> (or <b>Tools</b>) and <b>English</b>.') + do('Store icon', 'Add <code>store-icon-128.png</code> from the <code>store</code> folder.') + do('Screenshots', 'Add the five numbered images from the <code>store</code> folder, in this order.', f'<div class="pics">{pics}</div>') + do('Small promo tile', 'Add <code>promo-440x280.png</code> from the same folder.') \
 + '<h2>Privacy</h2>' + copy('Single purpose', block('**Single purpose')) + '<p class="hint">Permission justifications: one box for each.</p>' + perms \
 + do('Remote code', 'Choose <b>No</b>.') + do('Data usage', 'Tick <b>Web history</b> and <b>Website content</b>. Leave the rest empty. Then read the statements about selling and misusing data, and tick them if you agree.') + do('Privacy policy', 'Paste the public link to your privacy policy. Test it in a private window first. It should open without signing in.') \
 + '<h2>Test instructions</h2>' + copy('Test instructions', block('## Test instructions (if shown)'), 'Only if the dashboard shows this page.') + '<h2>Finish</h2>' + do('Save, check, submit', 'Click <b>Save draft</b>, look over each page, then click <b>Submit for Review</b>.')
page = '''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Warren store helper</title><style>
:root{color-scheme:light dark;--bg:light-dark(#ebedef,#25282d);--card:light-dark(#fff,#32363c);--ink:light-dark(#1b1e22,#f2f4f6);--mut:light-dark(#555b63,#b2b8c0);--line:light-dark(#cfd4d9,#4b525b)}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,sans-serif}main{max-width:720px;margin:0 auto;padding:40px 16px 80px}
h1{font-size:30px;margin:0 0 4px}h2{font-size:22px;margin:40px 0 12px}h3{font-size:16px;margin:0}p{margin:4px 0;color:var(--mut)}.hint{margin:20px 0 10px}
section{background:var(--card);border-radius:12px;padding:14px 16px;margin:0 0 10px;box-shadow:0 0 0 1px var(--line)}section header{display:flex;justify-content:space-between;align-items:center;gap:12px}
button{font:600 15px system-ui;min-width:96px;height:40px;border:0;border-radius:9px;background:var(--ink);color:var(--card);cursor:pointer}button.done{background:light-dark(#2f6b43,#8ccf9a)}:focus-visible{outline:3px solid #3f86e0;outline-offset:2px}
pre{font:14px/1.5 system-ui,sans-serif;white-space:pre-wrap;margin:10px 0 0;color:var(--mut);max-height:190px;overflow:auto}label{display:flex;gap:12px;cursor:pointer}input{width:20px;height:20px;margin:3px 0 0;flex:none}code{font-size:.93em}
.pics{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-top:12px}.pics img{width:100%;border-radius:5px;display:block}
</style></head><body><main><h1>Warren store helper</h1><p>Keep this open beside the <a href="https://chrome.google.com/webstore/devconsole" target="_blank">developer dashboard</a> and work down the page.</p>''' + body + '''</main><script>
for (const b of document.querySelectorAll('button')) b.onclick = async () => {
  const el = document.getElementById(b.dataset.for);
  try { await navigator.clipboard.writeText(el.textContent); } catch { const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.execCommand('copy'); s.removeAllRanges(); }
  b.textContent = 'Copied'; b.classList.add('done');
};
</script></body></html>'''
(root / 'fill-in.html').write_text(page)
