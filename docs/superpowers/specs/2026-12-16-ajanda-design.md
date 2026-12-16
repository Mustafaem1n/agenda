# Ajanda — Kişisel Görev, Takvim ve Not Uygulaması · Tasarım Belgesi

Tarih: 2026-12-16 · Durum: onaylandı (2026-12-16)
Görsel taslaklar: `.superpowers/brainstorm/58302-1797404669/content/` (kagit-stili, yerlesim, gorev-karti, takvim, notlar, ozet)

## 1. Amaç ve neden

Tek bir kişinin (kullanıcının kendisinin) gündelik hayatını yönettiği, kâğıt ajanda hissi veren bir web uygulaması: görevleri elle girer, takvimde görür, hatırlatma kurar, not alır, her şeye hızlıca erişir. Backend olmayacak; veriler tarayıcıda durur, cihaz değiştirirken dışa/içe aktarma ile taşınır. Vercel'de statik site olarak yayınlanır (kullanıcının Vercel'de başka bir ücretsiz projesi var; bu proje sunucu fonksiyonu kullanmadığı için onun kotasına yük bindirmez).

## 2. Hedefler

- Görev ekleme, düzenleme, tamamlama; tarih, saat aralığı, etiket, öncelik, tekrar, alt görev, not, birden fazla hatırlatma.
- Takvim: ay / hafta / gün görünümleri, sürükle-bırak ile taşıma ve süre değiştirme.
- Hatırlatmalar: uygulama içi bildirim + (izin verilirse) işletim sistemi bildirimi; kaçırılanlar listesi.
- Notlar: serbest, liste, günlük, sabitlenmiş; not↔not ve not↔görev bağlantısı.
- Hızlı erişim: doğal dilde hızlı ekleme çubuğu, Ctrl+K arama/komut paleti, klavye kısayolları ve her zaman görülebilen kısayol kartı.
- Özet: haftalık istatistik, alışkanlık serileri.
- Yedek: tam JSON dışa/içe aktarma, .ics takvim dışa aktarma, notları .md olarak indirme.
- PWA: telefona/bilgisayara kurulabilir, çevrimdışı çalışır.

## 3. Hedef olmayanlar

- Çok kullanıcı, hesap, giriş, paylaşım.
- Sunucu, veritabanı sunucusu, otomatik bulut senkronizasyonu.
- Tarayıcı tamamen kapalıyken bildirim (sunucu gerektirir; ileride ayrı bir iş olarak eklenebilir).
- Google Takvim ile canlı iki yönlü senkron (sadece .ics dosyası dışa aktarma var).

## 4. Anti-hedefler (çalışsa bile başarısızlık sayılır)

- Veri kaybı: içe aktarma yanlışlıkla her şeyi silerse, ya da kullanıcı yedek almadan haftalarca kalırsa ve uyarılmazsa.
- Hızlı ekleme yavaş veya güvenilmez olursa (yanlış tarih anlarsa ve bunu kaydetmeden önce göstermezse).
- Ajanda teması "üstüne giydirilmiş" gibi durur, okunabilirliği bozarsa.

## 5. Kısıtlar

- Yalnız frontend. Barındırma: Vercel (statik). Hiçbir veri Vercel'e gitmez.
- Veriler tarayıcıda IndexedDB'de. Kullanıcı site verisini silerse veriler gider → yedek hatırlatması şart.
- Arayüz dili Türkçe. Hafta Pazartesi başlar. Tarih biçimi GG.AA.YYYY, saat 24 saat.
- Hatırlatma sadece uygulama (sekme veya kurulu PWA) açıkken / arka planda çalışırken tetiklenir.

## 6. Yaklaşımlar

| Yol | Ne | Artısı / eksisi |
|---|---|---|
| **1 · Vite + React + TypeScript + IndexedDB (Dexie)** ✅ seçilen | Statik SPA, PWA eklentisi | Çok parçalı etkileşimli arayüze en uygun; IndexedDB büyük veriyi rahat taşır; Vercel'de sıfır ayarla statik yayın. |
| 2 · Next.js | Vercel'in framework'ü | Gücü sunucu tarafında; backend olmayınca gereksiz ağırlık. |
| 3 · Tek dosya, framework'süz | Düz HTML/JS | En sade, ama bu kadar özellikle hızla yönetilemez hâle gelir. |

Kullanıcı 1. yolu seçti.

## 7. Görsel dil — "Kraft kâğıt & mürekkep" (kullanıcının seçimi)

- Zemin: kraft kahve `#d9c4a1`, ince yatay çizgili sayfa dokusu; kart/kâğıt yüzeyi `#efe3cb`.
- Mürekkep (ana metin, birincil düğme): lacivert `#1f2a44`. Vurgu / uyarı / "bugün" / öncelik: kırmızı `#b5332a`.
- Yazı: başlıklar Fraunces (büyük harf), gövde IBM Plex Mono. (Fontlar uygulamayla birlikte paketlenir, çevrimdışı çalışsın.)
- Motifler: kırmızı "damga" etiketleri (BUGÜN, KAÇIRILANLAR, YÜKSEK, SON YEDEK), kesikli çerçeveli giriş alanları, hafif ofset gölgeli kartlar, tamamlanan görevde kırmızı üstü çizili yazı.
- Etiket renkleri: kullanıcı her etikete paletten renk seçer; takvimde görev blokları bu renkle görünür.
- Erişilebilirlik: metin/zemin kontrastı WCAG AA'yı geçmeli; geçmeyen tonlar koyulaştırılır.

## 8. Ekran yerleşimi — "Açık ajanda" (kullanıcının seçimi)

- **Masaüstü:** ekran iki sayfalık açık bir ajanda. Sol sayfa + orta "cilt" gölgesi + sağ sayfa. Ajandanın sağ kenarında dikey **ayraç sekmeleri**: Takvim · Görevler · Notlar · Özet (aktif olan kırmızı).
- **En üstte hızlı ekleme çubuğu** her sekmede var.
- **Mobil (dar ekran) — ikincil cihaz** (kullanıcı kararı: ağırlıklı bilgisayar, telefonda göz atma ve hızlı ekleme): basit duyarlı yerleşim, tek sütun; sağ sayfa sol sayfanın altına dizilir (ayrı ekran/geri yığını yok); menü alta sabit çubuk olur; sağ altta (+) hızlı ekle düğmesi. Hafta görünümü telefonda yatay kaydırmalı aynı ızgara olabilir; ayrı mobil tasarım gerekmez. Dokunmatik sürükle-bırak "olursa iyi", zorunlu değil.
- Sağ alt köşede her ekranda **(?)** düğmesi → kısayol kartı.

### Sekmelerin sol / sağ sayfaları

| Sekme | Sol sayfa | Sağ sayfa |
|---|---|---|
| Takvim | Ay / Hafta / Gün görünümü | Seçili günün görevleri + günlük not; göreve tıklayınca detay kartı |
| Görevler | Liste: Bugün (en üstte KAÇIRILANLAR ve GECİKENLER), Yaklaşan, Tarihsiz, Tamamlanan; etiket/öncelik süzgeci | Seçili görevin detay kartı |
| Notlar | Fiş kartları listesi (sabitler üstte), tür/etiket süzgeci | Not editörü |
| Özet | Haftalık istatistik | Alışkanlıklar + Yedek + kalıcı kısayol kartı |

> Not: "Görevler" sekmesi taslaklarda ayrıca çizilmedi; yukarıdaki yapı benim önerim (tasarımcı kararı).

## 9. Görevler

### 9.1 Alanlar
başlık · tarih (opsiyonel; yoksa "tarihsiz") · başlangıç saati / bitiş saati (opsiyonel; yoksa tüm gün) · etiketler · öncelik (1 yüksek, 2 orta, 3 düşük, yok) · tekrar kuralı · hatırlatmalar (birden fazla, "X önce") · alt görevler (işaretlenebilir) · not (düz metin) · tamamlandı bilgisi · oluşturma/güncelleme zamanı.

### 9.2 Hızlı ekleme dili
Yazarken çubuğun altında "Anladığım:" satırında çözümlenen parçalar çip olarak görünür; Enter'a basmadan önce kullanıcı doğrular.

| Yazım | Anlamı |
|---|---|
| `bugün`, `yarın`, `öbür gün`, gün adları (`cuma`), `20.12`, `20.12.2027` | tarih (gün adı = bir sonraki o gün) |
| `14:00`, `9.30`, `14:00-15:30` | saat / saat aralığı |
| `#etiket` | etiket (yoksa oluşturulur) |
| `!1` `!2` `!3` | öncelik |
| `her gün`, `her hafta`, `her salı`, `her ayın 1'i`, `her yıl` | tekrar |
| `h10dk`, `h1s`, `h1g` ve eşdeğeri `⏰10dk` vb. | hatırlatma (10 dk / 1 saat / 1 gün önce); birden fazla yazılabilir |
| Satır `N ` ile başlarsa | görev değil not olarak kaydedilir |

Kalan metin = başlık. Tanınmayan bir şey başlıkta kalır, hata vermez.

Belirsiz durumlar (tasarımcı kararı; çiplerde her zaman görüldüğü için kullanıcı Enter'dan önce düzeltebilir):
- `:` içeren sayı her zaman saattir. `.` içeren sayıda ikinci kısım 1–12 ise tarih (`9.12` = 9 Aralık), 13–59 ise saat (`9.30` = 09:30).
- Tarihsiz saat (`14:00 dişçi`): bugün; o saat geçtiyse yarın.
- Yıl yazılmamış ve bu yıl geçmiş tarih (`20.01`): gelecek yıl.
- Tüm gün görevde hatırlatma: görev gününün 09:00'ı baz alınır (`h1g` = bir önceki gün 09:00).
- Tarihsiz görevde hatırlatma: eklenmez; çip "tarih gerekli" uyarısıyla soluk gösterilir.

### 9.3 Tekrarlayan görevler
Tekrar kuralı görevde saklanır; takvim örnekleri hesaplanarak gösterilir. Bir örneği tamamlamak sadece o günü tamamlar. Bitiş: yok / tarih / N kez. Tek bir örneği düzenlerken "sadece bu / bundan sonrakiler / hepsi" sorulur.

Geçmişte tamamlanmamış örnekler (tasarımcı kararı): tekrarlayan bir görevin kaçırılan örnekleri GECİKENLER'de tek satır olarak görünür ("Spor · 3 kez kaçırıldı"); tamamlamak sadece en son örneği kapatır, eskiler "atlandı" sayılır. Haftalık özetteki geciken sayısı da görev başına bir sayılır. Tamamlanma ve istisnalar tarih bazında saklanır.

### 9.4 Detay kartı
Taslaktaki gibi (gorev-karti.html): alanlar satır satır, hatırlatmalar çip olarak (+ ekle), altta Kaydet · "📆 Telefon takvimine ekle (.ics)" · Sil. Silmede 5 sn'lik "Geri al" bildirimi.

## 10. Takvim

- **Ay:** 7 sütun, Pazartesi başlangıç, hafta numarası. Gün kutusunda etiket renginde görev şeritleri, sığmayan "+N daha". Bugün kırmızı çerçeve. Güne tıkla → sağ sayfada o gün. Görevi başka güne sürükle → tarih değişir.
- **Hafta:** saatli çizelge (varsayılan 07:00–23:00 görünür, kaydırılabilir). Kırmızı "şu an" çizgisi. Boş alana tıkla-sürükle → o aralıkta yeni görev (detay kartı açılır). Bloğu sürükle → gün/saat değişir; alt kenarını çek → süre değişir (15 dk adım). Altta "Tarihsiz görevler" tepsisi; oradan takvime sürüklenebilir.
- **Gün:** sol sayfa tek günün saat çizelgesi, sağ sayfa listesi + günlük not.
- **Türkiye resmi tatilleri** otomatik işaretli (sabit tatiller + yıla göre değişen dini bayramlar; en az önümüzdeki birkaç yıl için gömülü tablo).
- Sürükle-bırak öncelikle fare için; mobilde dokunmatik destek zorunlu değil (telefon ikincil).

## 11. Hatırlatmalar

- Uygulama açıkken bir zamanlayıcı yaklaşan hatırlatmaları izler; zamanı gelince ekranın köşesinde kraft temalı bildirim: **Tamamlandı · 10 dk ertele · 1 saat ertele · Yarına at**.
- Kullanıcı izin verirse aynı anda işletim sistemi bildirimi (Notification API). İzin ilk hatırlatma kurulduğunda istenir.
- Uygulama kapalıyken zamanı geçen hatırlatmalar, açılışta "Bugün" listesinin tepesinde **KAÇIRILANLAR** damgasıyla toplanır (her biri tek tek veya topluca "görüldü").
- Kapalıyken de hatırlatma isteyen görevler için: detay kartındaki .ics düğmesi telefonun kendi takvimine alarm içeren bir etkinlik indirir.

## 12. Notlar

- Türler: **serbest** (kalın, italik, başlık, madde işaretli liste), **liste** (işaretlenebilir maddeler), **günlük** (her günün sağ sayfasının altında o güne bağlı), **sabitlenmiş** (bir bayrak; listede en üstte, takvim sayfasında kısayol).
- Otomatik kaydetme ("Otomatik kaydedildi · 14:32").
- `[[Not adı]]` → başka nota bağlantı; `@Görev adı` → göreve bağlantı (yazarken öneri listesi çıkar). Tıklayınca ilgili not/görev açılır.
- Etiketlenebilir, aranabilir, tek tek `.md` olarak indirilebilir.
- Saklama biçimi (tasarımcı kararı, plan aşamasında netleşti): editörün yapısal belgesi (Tiptap JSON) saklanır; Markdown yalnızca dışa aktarmada üretilir.
- Bağlantılar kimliğe (ID) bağlıdır, başlığa değil (tasarımcı kararı): bağlantı düğümü hedefin kimliğini tutar, editörde hedefin güncel adı gösterilir. Not/görev yeniden adlandırılınca bağlantı bozulmaz. `.md` olarak dışa aktarırken düz `[[Not adı]]` / `@Görev adı` yazılır.

## 13. Hızlı erişim

- **Ctrl+K / ⌘K paleti:** notlar, görevler ve komutlar birlikte aranır, gruplanmış sonuç; Enter ile aç/çalıştır. Komutlar: yeni not, yeni görev, sekmeye git, yedeği indir, içe aktar, bugüne git, vb.
- **Klavye kısayolları** (yazı alanındayken devre dışı):

| Tuş | İş |
|---|---|
| `N` | hızlı ekleme çubuğuna odaklan |
| `Ctrl/⌘ K` | arama / komut paleti |
| `?` | kısayol kartı |
| `1` `2` `3` `4` | Takvim / Görevler / Notlar / Özet |
| `T` | bugüne dön |
| `←` `→` | önceki / sonraki dönem |
| `M` `W` `D` | ay / hafta / gün görünümü |
| `Space` | seçili görevi tamamla |
| `E` | seçili görevi düzenle |
| `Del` | seçili görevi sil (geri al ile) |
| `Esc` | kart / palet kapat |

- **Kısayol kartı** (kullanıcının özel isteği): `?` tuşu veya sağ alttaki (?) düğmesi ile her ekrandan açılır; Özet sayfasında da kalıcı olarak görünür. İçinde hem klavye kısayolları hem hızlı ekleme dili tablosu vardır. Kısayollar tek bir kaynakta tanımlanır, kart oradan üretilir (kısayol değişirse kart da güncel kalır).

## 14. Özet

- Haftalık: tamamlanan (geçen haftayla kıyas), geciken (isimleriyle), yazılan not sayısı; günlere göre tamamlanan çubuk grafik; etiketlere göre dağılım. Hafta değiştirilebilir (← →).
- **Alışkanlıklar:** ad + emoji + hedef sıklık (her gün / haftada X gün). Son 14 gün kare kare; kareye tıkla = yapıldı/yapılmadı. 🔥 seri sayısı. Alışkanlıklar görevlerden ayrı bir kayıttır.

## 15. Yedek, içe/dışa aktarma

- **Tümünü indir (.json):** tüm veri + şema sürümü + dışa aktarma tarihi. Dosya adı `ajanda-yedek-YYYY-MM-DD.json`.
- **Kullanım biçimi** (kullanıcı kararı): cihazlar arası geçiş **ara sıra taşıma**dır (yeni cihaz vb.), iki cihazı paralel kullanıp sürekli eşitleme değil. Bu yüzden silinen kayıt izi (tombstone) ve gelişmiş birleştirme gerekmez.
- **İçe aktar:** dosyayı doğrular (şema sürümü, bozuk dosya), özet gösterir ("142 görev, 37 not, 3 alışkanlık"), sonra sorar: **Birleştir** (aynı kimlikli kayıtta daha yeni güncellenen kazanır) ya da **Üzerine yaz**. Üzerine yazmadan önce mevcut veri otomatik olarak bir yedek dosyası olarak indirilir.
- **Takvimi indir (.ics):** tarihli tüm görevler, tekrar kuralları ve hatırlatmalar (VALARM) ile.
- **Notları indir:** her not bir `.md`, hepsi tek zip.
- **Yedek hatırlatması:** son yedekten 7 gün geçtiyse Özet'te ve açılışta kırmızı "SON YEDEK: N GÜN ÖNCE" damgası.
- Tarayıcıdan kalıcı depolama izni istenir (`navigator.storage.persist()`), tarayıcının veriyi kendiliğinden silme riskini azaltmak için.

## 16. PWA ve yayın

- Kurulabilir PWA (manifest, ikon, kraft açılış rengi), service worker ile çevrimdışı çalışma; yeni sürüm gelince "Yeni sürüm var · Yenile" bildirimi.
- Vercel'de yeni, ayrı bir proje; statik build (`vite build` → `dist`). SPA yönlendirmesi için tüm yollar `index.html`'e.

## 17. Tasarımcıya / geliştiriciye bırakılanlar

- Klasör yapısı, durum yönetimi, tarih kütüphanesi, sürükle-bırak kütüphanesi, editör bileşeni seçimi.
- Veritabanı şemasının ayrıntısı (sürümlü olmalı; ileride göç yapılabilsin).
- Test kapsamı (en azından hızlı ekleme çözümleyicisi, tekrar hesaplama, içe aktarma birleştirme mantığı birim testli olmalı).
- Boş durumlar (ilk açılışta örnek içerik veya kısa tanıtım), animasyon ayrıntıları, ikonlar.
