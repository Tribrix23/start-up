<p align="center">
  <a href="https://pollybase.vercel.app"><img src="../../public/pollybase-symbol-transparent.png" alt="Pollybase" width="112" height="112" /></a>
</p>

<h1 align="center">Pollybase</h1>
<p align="center"><strong>आपके डेटाबेस। एक कंट्रोल प्लेन।</strong></p>
<p align="center">पहले से इस्तेमाल कर रहे डेटाबेस कनेक्ट करें। PollyDB के साथ बनाएँ। अपने डेटा और संचालन को एक वर्कस्पेस में लाएँ।</p>

<p align="center">
  <a href="https://pollybase.vercel.app"><strong>Pollybase देखें ↗</strong></a> ·
  <a href="https://pollybase.vercel.app/docs">दस्तावेज़</a> ·
  <a href="../../CONTRIBUTING.md">योगदान दें</a>
</p>

<p align="center"><sub>विकास जारी है · Apache 2.0</sub></p>

<p align="center">
  <a href="../../README.md">English</a> ·
  <a href="README.fil.md">Filipino</a> ·
  <a href="README.es.md">Español</a> ·
  <a href="README.pt-BR.md">Português brasileiro</a> ·
  <a href="README.fr.md">Français</a> ·
  <a href="README.de.md">Deutsch</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ar.md">العربية</a> ·
  <a href="README.it.md">Italiano</a> ·
  <a href="README.nl.md">Nederlands</a> ·
  <a href="README.tr.md">Türkçe</a> ·
  <a href="README.pl.md">Polski</a> ·
  <a href="README.uk.md">Українська</a> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.id.md">Bahasa Indonesia</a> ·
  <a href="README.vi.md">Tiếng Việt</a> ·
  <a href="README.ko.md">한국어</a> ·
  <strong>हिन्दी</strong> ·
  <a href="README.bn.md">বাংলা</a> ·
  <a href="README.th.md">ไทย</a>
</p>

![Pollybase — एक्सप्लोर करें](../assets/data-workspace.png)

## कई स्रोत। काम करने की एक जगह।

Pollybase, PostgreSQL और MongoDB डेटाबेस को जोड़ता है और आपके एप्लिकेशन के लिए अंतर्निहित स्टोरेज देता है। टेबल देखें, रिकॉर्ड सँभालें और क्लस्टर API के ज़रिए अपने एप्लिकेशन को सीमित दायरे वाला एक्सेस दें।

- **कनेक्ट करें.** RDS, Neon, Supabase और MongoDB Atlas पर संगत डेटाबेस जोड़ें।
- **बनाएँ.** JSON रिकॉर्ड और निर्धारित डेटा प्रकारों वाली PostgreSQL टेबल के लिए PollyDB पार्टिशन बनाएँ।
- **एक्सप्लोर करें.** डेटा देखें, स्कीमा की तुलना करें, समर्थित रिकॉर्ड संपादित करें और CSV फ़ाइलें आयात करें।
- **व्यवस्थित करें.** वर्कस्पेस से PostgreSQL शार्डिंग और रेप्लिकेशन नीतियाँ कॉन्फ़िगर करें।

## Pollybase के हिस्से कैसे जुड़ते हैं

```mermaid
flowchart TB
    workspace["वर्कस्पेस"] --> web["Next.js एप्लिकेशन"]
    app["एप्लिकेशन सर्वर"] -->|"Cluster API"| web
    web --> engine["Go सेवा"]
    web --> control["कंट्रोल प्लेन PostgreSQL"]
    engine --> control
    engine --> postgres["कनेक्टेड PostgreSQL"]
    engine --> mongodb["कनेक्टेड MongoDB"]
    engine --> storage["PollyDB स्टोरेज"]

    classDef entry fill:#f4f1ff,stroke:#b4a6f5,color:#302452
    classDef core fill:#5941d9,stroke:#5941d9,color:#ffffff
    classDef data fill:#f8f9fc,stroke:#cbd1e0,color:#24324a
    class workspace,app entry
    class web,engine core
    class control,postgres,mongodb,storage data
```

- **वर्कस्पेस.** Next.js इंटरफ़ेस डेटा एक्सप्लोरेशन, क्लस्टर कॉन्फ़िगरेशन और अकाउंट एक्सेस को एक साथ लाता है।
- **डेटा सेवा.** Go सेवा डेटाबेस अडैप्टर, क्लस्टर API एक्सेस और नीति वर्कफ़्लो को जोड़ती है।
- **स्टोरेज.** PostgreSQL में कंट्रोल प्लेन का डेटा और PollyDB स्टोरेज रहता है; कनेक्ट किए गए डेटाबेस अपने प्रदाताओं के पास ही रहते हैं।

## जानें कि क्या हो रहा है

कनेक्शन की देरी, ट्रांज़ैक्शन गतिविधि और डेटाबेस की स्थिति एक ही व्यू में देखें।

![Pollybase — जानें कि क्या हो रहा है](../assets/monitoring.png)

<details>
<summary><strong>लॉग और अलर्ट देखें</strong></summary>

API गतिविधि खोजें और स्रोत, समय तथा गंभीरता के आधार पर इवेंट फ़िल्टर करें।

![Pollybase — लॉग और अलर्ट देखें](../assets/logs-alerts.png)

</details>

<details>
<summary><strong>स्टोरेज और इन्फ्रास्ट्रक्चर देखें</strong></summary>

स्टोरेज कोटा देखें, PollyDB पार्टिशन सँभालें और गेटवे कनेक्शन पूल की सीमाएँ कॉन्फ़िगर करें।

![Pollybase — स्टोरेज और इन्फ्रास्ट्रक्चर देखें](../assets/infrastructure.png)

</details>

### इन तकनीकों से निर्मित

**Next.js · React · TypeScript · Go · PostgreSQL**

### अपनी भाषा में पढ़ें

ये अनुवाद इस README के लिए हैं। स्क्रीनशॉट में इंटरफ़ेस की मूल भाषा बनी रहती है।

---

<p align="center"><a href="https://pollybase.vercel.app"><strong>अपना वर्कस्पेस देखें ↗</strong></a></p>

[योगदान दें](../../CONTRIBUTING.md) · [आचार संहिता](../../CODE_OF_CONDUCT.md) · [सुरक्षा](../../SECURITY.md) · [Apache 2.0](../../LICENSE)
