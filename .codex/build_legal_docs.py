from pathlib import Path
import re, zipfile, json
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.enum.text import WD_COLOR_INDEX

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'docs' / 'legal'
OWNER = 'John David L. Perez'
EMAIL = 'johndavidperez15@gmail.com'

def inline(p, text):
    for i, part in enumerate(re.split(r'(\*\*.*?\*\*)', text)):
        bold = part.startswith('**') and part.endswith('**')
        content = part[2:-2] if bold else part
        for piece in re.split(r'(\[[^\]]+\]|_{4,})',content):
            if not piece: continue
            r=p.add_run(piece);r.bold=bold
            if re.fullmatch(r'\[[^\]]+\]|_{4,}',piece):
                r.font.highlight_color=WD_COLOR_INDEX.YELLOW
                r.bold=True

def personalize(line, owner_signature):
    if owner_signature:
        if line.startswith('Printed legal name:'): return f'Printed legal name: {OWNER}'
        if line.startswith('Capacity or position:') or line.startswith('Capacity:'): return 'Capacity: Individual Project Owner'
        if line.startswith('Electronic signing email:'): return f'Electronic signing email: {EMAIL}'
    if line.startswith('Signature:'): return 'Signature: [SIGN HERE] ________________________________________'
    return line

def build(src, dst, label):
    d = Document()
    sec = d.sections[0]
    sec.page_width, sec.page_height = Inches(8.5), Inches(11)
    sec.top_margin = sec.bottom_margin = sec.left_margin = sec.right_margin = Inches(1)
    sec.header_distance=sec.footer_distance=Inches(.4)
    for name in ['Normal','Title','Subtitle','Heading 1','Heading 2','List Bullet','List Number','Header','Footer']:
        s=d.styles[name]
        s.font.name='Times New Roman'
        s.font.size=Pt(12)
        s.font.color.rgb=RGBColor(0,0,0)
        rpr=s.element.get_or_add_rPr()
        fonts=rpr.find(qn('w:rFonts'))
        if fonts is not None:
            for k in list(fonts.attrib):
                if 'Theme' in k: del fonts.attrib[k]
            for k in ['ascii','hAnsi','eastAsia','cs']: fonts.set(qn('w:'+k),'Times New Roman')
        s.paragraph_format.line_spacing=1.1
        s.paragraph_format.space_after=Pt(6)
    d.styles['Title'].font.size=Pt(18)
    d.styles['Footer'].font.size=Pt(9)
    for b in d.styles['Title'].element.xpath('./w:pPr/w:pBdr'): b.getparent().remove(b)
    for name,size in [('Heading 1',15),('Heading 2',12)]:
        s=d.styles[name];s.font.size=Pt(size);s.font.bold=True
        s.paragraph_format.space_before=Pt(12);s.paragraph_format.keep_with_next=True
    hp=sec.header.paragraphs[0]
    hp.paragraph_format.space_after=Pt(0)
    logo=hp.add_run().add_picture(str(ROOT/'public'/'pollybase-wordmark.png'),width=Inches(1.5))
    logo._inline.docPr.set('descr','Pollybase logo and wordmark')
    f=sec.footer.paragraphs[0];f.alignment=0
    f.add_run('Pollybase - Draft for completion')
    tab=OxmlElement('w:ptab')
    for k,v in [('alignment','right'),('relativeTo','margin'),('leader','none')]: tab.set(qn('w:'+k),v)
    f.add_run()._r.append(tab)
    f.add_run('Page ')
    for field,after in [('PAGE',' of '),('NUMPAGES','')]:
        fld=OxmlElement('w:fldSimple');fld.set(qn('w:instr'),field);f._p.append(fld)
        if after:f.add_run(after)
    for r in f.runs:r.font.size=Pt(9)
    lines=src.read_text(encoding='utf-8').splitlines()
    in_signatures=False
    owner_signature=False
    for line in lines:
        line=line.strip()
        if not line: continue
        if line.startswith('### Project Owner'):owner_signature=True
        elif line.startswith('### Maintainer'):owner_signature=False
        line=personalize(line,owner_signature)
        if line.startswith('# '):
            p=d.add_paragraph(line[2:],style='Title')
            note=d.add_paragraph()
            inline(note,'Completion guide: Replace every yellow-highlighted [field]. Yellow signature areas must be completed by the named signer. Dates and signing places remain blank until execution.')
            for r in note.runs:r.font.size=Pt(10)
        elif line.startswith('## '):
            heading=line[3:]
            p=d.add_paragraph(heading,style='Heading 1')
            if heading=='Signatures': in_signatures=True
        elif line.startswith('### '):
            p=d.add_paragraph(line[4:],style='Heading 2')
        else:
            style='Normal'
            if line.startswith('- '): style='List Bullet';line=line[2:]
            elif re.match(r'^\d+\. ',line): style='List Number';line=re.sub(r'^\d+\. ','',line)
            p=d.add_paragraph(style=style);inline(p,line)
        p.paragraph_format.widow_control=True
        if in_signatures:
            if line.startswith('Signature:'): p.paragraph_format.space_before=Inches(.65)
            if not line.startswith('## '): p.paragraph_format.keep_with_next=True
            if line.startswith('Place of signing:') or line.startswith('Electronic signing email:'):
                p.paragraph_format.keep_with_next=False
    d.core_properties.author=OWNER
    d.core_properties.title=label
    d.core_properties.subject='Philippine maintainer agreement draft for completion and legal review'
    d.core_properties.keywords='Pollybase, draft, Philippines, Negros Occidental'
    d.save(dst)
    check=Document(dst)
    with zipfile.ZipFile(dst) as z:
        assert z.testzip() is None
    assert len(check.paragraphs)>30
    assert any('Signatures'==p.text for p in check.paragraphs)
    assert not any('**' in p.text for p in check.paragraphs)
    print(json.dumps({'file':str(dst),'paragraphs':len(check.paragraphs),'bytes':dst.stat().st_size}))

build(ROOT/'NDA.md', OUT/'Pollybase-Maintainer-NDA-Revised.docx','Maintainer Non-Disclosure Agreement')
build(OUT/'MAINTAINER-AGREEMENT.md', OUT/'Pollybase-Maintainer-Agreement-Revised.docx','Startup Maintainer Agreement')
