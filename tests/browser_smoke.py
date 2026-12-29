from playwright.sync_api import sync_playwright
from pathlib import Path
from PIL import Image
import tempfile
import os
base=os.environ.get('WTI_TEST_URL','http://127.0.0.1:3000')
tmp=tempfile.TemporaryDirectory(); png=str(Path(tmp.name)/'input.png')
Image.new('RGB',(100,50),'#245bd9').save(png)
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True, **({'executable_path':os.environ['CHROMIUM_PATH']} if 'CHROMIUM_PATH' in os.environ else {}))
 page=browser.new_page(viewport={'width':1440,'height':1000},device_scale_factor=1,accept_downloads=True)
 errors=[]; page.on('pageerror',lambda e:errors.append(str(e)))
 def go(path):
  response=page.goto(base+path); assert response.status==200,(path,response.status)
  page.wait_for_load_state('networkidle')
 def result(text):
  page.get_by_label('Result',exact=True).wait_for()
  assert text in page.get_by_label('Result',exact=True).input_value(),(text,page.get_by_label('Result',exact=True).input_value())
 def tool(slug): go('/tools/'+slug)
 go('/'); page.screenshot(path=str(Path(tmp.name)/'home.png'),full_page=True)
 go('/tools'); assert page.locator('.tool-card').count()==20
 page.get_by_role('button',name='Image',exact=True).click(); assert page.locator('.tool-card').count()==4
 page.get_by_label('Search tools').fill('webp'); assert page.locator('.tool-card').count()==1
 for slug,inp,button,expected in [
 ('word-counter','one two','Count words','"words": 2'),
 ('case-converter','hello WORLD','Upper case','HELLO WORLD'),
 ('text-cleaner','a\na\n b ','Convert / process','a\nb'),
 ('slug-generator','Hello World','Generate','hello-world'),
 ('json-formatter','{"hello":1}','Format JSON','"hello": 1'),
 ('base64','hello','Convert / process','aGVsbG8='),
 ('url-encoder','x y','Convert / process','x%20y'),
 ('sha256-generator','abc','Generate','ba7816bf8f01cfea')]:
  tool(slug);page.get_by_label('Input text').fill(inp);page.get_by_role('button',name=button,exact=True).click();result(expected)
 tool('meta-tag-generator');page.get_by_label('Page title').fill('Hello');page.get_by_label('Meta description').fill('Testing');page.get_by_role('button',name='Generate',exact=True).click();result('<title>Hello</title>')
 tool('utm-builder');page.get_by_label('Destination URL').fill('https://example.com');page.get_by_label('Campaign source').fill('news');page.get_by_label('Campaign medium').fill('email');page.get_by_label('Campaign name').fill('launch');page.get_by_role('button',name='Convert / process',exact=True).click();result('utm_campaign=launch')
 tool('password-generator');page.get_by_role('button',name='Generate',exact=True).click();assert len(page.get_by_label('Result',exact=True).input_value())==20
 tool('uuid-generator');page.get_by_role('button',name='Generate',exact=True).click();assert len(page.get_by_label('Result',exact=True).input_value().splitlines())==20
 tool('timestamp-converter');page.get_by_label('Timestamp or date').fill('0');page.get_by_role('button',name='Convert / process',exact=True).click();result('1970-01-01')
 for slug,rate,expected in [('gst-calculator','18','1,180.00'),('discount-calculator','10','900.00')]:
  tool(slug);page.get_by_label('Amount (₹)').fill('1000');page.locator('input[type=number]').nth(1).fill(rate);page.get_by_role('button',name='Calculate',exact=True).click();result(expected)
 tool('invoice-generator');page.get_by_label('Your business').fill('Test Co');page.get_by_label('Bill to').fill('Client');page.get_by_label('Invoice date').fill('2026-12-23');page.get_by_role('button',name='+ Add item').click();assert page.get_by_label('Item 2').is_visible();page.get_by_label('Item 2').fill('Extra');page.evaluate('window.print=()=>{window.didPrint=true}');page.get_by_role('button',name='Print / Save as PDF').click();assert page.evaluate('window.didPrint')==True
 for slug in ['image-compressor','image-resizer','webp-converter','png-converter']:
  tool(slug);page.get_by_label('Choose an image').set_input_files(png);page.get_by_role('button',name='Process image').wait_for()
  if slug=='image-resizer':page.get_by_label('Width (px)').fill('50')
  page.get_by_role('button',name='Process image').click()
  with page.expect_download() as d: page.get_by_role('link',name='Download image').click()
  path=d.value.path(); image=Image.open(path)
  assert image.size==((50,25) if slug=='image-resizer' else (100,50))
 go('/marketplace');assert page.get_by_role('link',name='Download',exact=True).count()==3
 for a in page.get_by_role('link',name='Download',exact=True).all():
  with page.expect_download() as d: a.click()
  assert Path(d.value.path()).stat().st_size>0
 for path in ['/pricing','/services','/services/web-development','/contact','/account','/privacy','/terms','/sitemap.xml','/robots.txt']:go(path)
 assert page.goto(base+'/admin').status==404
 page.set_viewport_size({'width':390,'height':844});go('/');page.screenshot(path=str(Path(tmp.name)/'mobile.png'),full_page=True)
 assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
 page.get_by_label('Open navigation').click();assert page.get_by_role('navigation').get_by_role('link',name='Free tools').is_visible()
 assert not errors,errors
 print('PASS: 20 tools exercised, 3 downloads, public routes, denied admin, mobile layout and navigation; no uncaught browser errors.')
 browser.close()
