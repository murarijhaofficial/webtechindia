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
 go('/tools'); assert page.locator('.tool-card').count()==114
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
 go('/tools')
 for alias,slug in [('Character Counter','word-counter'),('Local Schema Generator','local-business-schema-generator')]:
  page.get_by_label('Search tools').fill(alias)
  assert page.locator('.tool-card[href="/tools/'+slug+'"]').count()==1,alias
 tool('meta-tag-analyzer')
 page.get_by_label('Or paste page HTML',exact=False).fill('<title>Sample SEO title</title><meta name="description" content="Sample description">')
 page.get_by_role('button',name='Analyze',exact=True).click()
 result('Sample SEO title')
 tool('xml-sitemap-generator')
 page.get_by_label('One absolute URL per line').fill('https://example.com/\nhttps://example.com/about')
 page.get_by_role('button',name='Generate sitemap').click()
 result('<loc>https://example.com/about</loc>')
 with page.expect_download() as d: page.get_by_role('button',name='Download',exact=True).click()
 assert d.value.suggested_filename=='sitemap.xml'
 tool('css-minifier')
 page.get_by_label('CSS source').fill('p { padding: 0px 0px 0px 0px; }')
 page.get_by_role('button',name='Minify CSS').click()
 result('p{padding:0}')
 tool('google-review-qr-code-generator')
 page.get_by_label('Google Place ID').fill('ChIJ_sample_place')
 page.get_by_role('button',name='Generate QR code').click()
 result('placeid=ChIJ_sample_place')
 with page.expect_download() as d: page.get_by_role('button',name='Download PNG').click()
 assert Image.open(d.value.path()).size==(500,500)
 tool('social-image-resizer')
 page.get_by_label('Image file').set_input_files(png)
 page.get_by_label('Social size').select_option('Square 1080×1080')
 page.get_by_role('button',name='Resize image').click()
 with page.expect_download() as d: page.get_by_role('button',name='Download PNG').click()
 assert Image.open(d.value.path()).size==(1080,1080)
 tool('serp-rank-checker')
 page.get_by_label('Topic or target keyword').fill('sample search')
 page.get_by_label('Domain',exact=True).fill('example.com')
 page.get_by_label('Organic result URLs in ranking order').fill('https://other.example/\nhttps://www.example.com/result')
 assert 'q=sample+search' in page.get_by_role('link',name='Open Google search').get_attribute('href')
 page.get_by_role('button',name='Check position').click()
 result('Position: 2')
 tool('keyword-position-tracker')
 page.get_by_label('Topic or target keyword').fill('sample search')
 page.get_by_label('Domain',exact=True).fill('example.com')
 page.get_by_label('Organic result URLs in ranking order').fill('5 https://example.com/result')
 page.get_by_role('button',name='Check and save position').click()
 result('Position: 5')
 page.reload()
 page.get_by_role('heading',name='Ranking history').wait_for()
 assert page.get_by_role('cell',name='5',exact=True).is_visible()
 tool('core-web-vitals-checker')
 page.get_by_label('Page URL',exact=True).fill('https://example.com/')
 page.get_by_label('75th-percentile LCP',exact=False).fill('1900')
 page.get_by_label('75th-percentile INP',exact=False).fill('160')
 page.get_by_label('75th-percentile CLS',exact=False).fill('0.08')
 page.get_by_role('button',name='Check measurements',exact=True).click()
 result('Meets all three good thresholds')
 tool('local-business-citation-tracker')
 page.get_by_label('One directory',exact=False).fill('Directory | https://example.com/listing | active')
 page.get_by_role('button',name='Save and export').click()
 result('"Directory","https://example.com/listing","active"')
 page.reload()
 page.wait_for_function("document.querySelector('textarea')?.value.includes('example.com/listing')")
 assert page.get_by_label('One directory',exact=False).input_value()=='Directory | https://example.com/listing | active'
 go('/marketplace');assert page.get_by_role('link',name='Download',exact=True).count()==3
 for a in page.get_by_role('link',name='Download',exact=True).all():
  with page.expect_download() as d: a.click()
  assert Path(d.value.path()).stat().st_size>0
 for path in ['/pricing','/services','/services/web-development','/contact','/account','/privacy','/terms','/sitemap.xml','/robots.txt']:go(path)
 assert page.goto(base+'/admin').status==404
 page.set_viewport_size({'width':390,'height':844});go('/');page.screenshot(path=str(Path(tmp.name)/'mobile.png'),full_page=True)
 assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
 page.get_by_label('Open navigation').click();assert page.get_by_role('navigation').get_by_role('link',name='Free tools').is_visible()
 go('/tools/category/keyword');assert page.locator('.tool-card').count()==10
 tool('keyword-density-checker')
 page.get_by_label('Text to analyze').fill('Solar panels and solar panels.')
 page.get_by_label('Topic or target keyword').fill('solar panels')
 page.get_by_role('button',name='Analyze keywords').click()
 result('Density: 40.00%')
 assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
 tool('keyword-competition-estimator')
 page.get_by_label('Topic or target keyword').fill('solar panels')
 page.get_by_label('Documents separated by blank lines').fill('Solar panels for homes\n\nWind power for homes')
 page.get_by_role('button',name='Analyze keywords').click()
 result('Corpus prevalence: 50.00%')
 assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
 tool('character-counter')
 page.get_by_label('Text to analyze').fill('e\u0301')
 page.get_by_role('button',name='Count characters').click()
 result('Grapheme clusters: 1')
 assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
 assert not errors,errors
 print('PASS: original tools and SEO tools exercised, 3 downloads, public routes, denied admin, mobile layout and navigation; no uncaught browser errors.')
 browser.close()
