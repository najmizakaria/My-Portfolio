"""Check the buildless site's links, semantics, and downloadable resume."""
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]


class SiteParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = []
        self.references = []
        self.headings = []
        self.downloads = []
        self.project_count = 0

    def handle_starttag(self, tag, attributes):
        attributes = dict(attributes)
        if 'id' in attributes:
            self.ids.append(attributes['id'])
        for name in ('href', 'src'):
            if name in attributes:
                self.references.append(attributes[name])
        if tag in ('h1', 'h2', 'h3'):
            self.headings.append(int(tag[1]))
        if tag == 'img':
            assert attributes.get('alt'), 'Meaningful images need alt text'
            assert 'width' in attributes and 'height' in attributes
        if tag == 'a' and attributes.get('target') == '_blank':
            assert 'noopener' in attributes.get('rel', '')
        if 'download' in attributes:
            self.downloads.append(attributes['href'])
        if 'project-card' in attributes.get('class', '').split():
            self.project_count += 1


site = SiteParser()
html = (ROOT / 'index.html').read_text(encoding='utf-8')
site.feed(html)
assert not [key for key, count in Counter(site.ids).items() if count > 1], 'Duplicate IDs'
assert site.headings.count(1) == 1, 'Use one main heading'
assert site.project_count == 3
assert 'IN DEVELOPMENT' in html
assert html.count('INTERFACE CONCEPT') == 3
assert 'SAMPLE DATA' in html
assert not any(phrase in html for phrase in ('[Your', '[Project', 'Hi, i\u2019m mina'))
for reference in site.references:
    url = urlsplit(reference)
    if url.scheme or url.netloc:
        continue
    if url.path:
        assert (ROOT / unquote(url.path)).is_file(), f'Missing local asset: {reference}'
    elif url.fragment:
        assert url.fragment in site.ids, f'Broken anchor: {reference}'
assert site.downloads and len(set(site.downloads)) == 1
resume = PdfReader(ROOT / site.downloads[0])
resume_text = '\n'.join(page.extract_text() for page in resume.pages)
assert len(resume.pages) == 2
assert '3.81' in resume_text and 'Bloom' in resume_text
assert 'REFERENCES' not in resume_text
assert '@gmi.edu.my' not in resume_text, 'Referee contact information must not be published'
print('PASS: local assets, anchors, content, semantics, and resume privacy')
