# Slagalica rešavač

Rešava svih sedam igara iz kviza Slagalica: **Slagalica, Moj broj, Skočko, Spojnice, Ko zna zna, Korak po korak, Asocijacije**.

Ima sopstveni AI koji radi na tvom uređaju. Ne treba mu ključ, nalog ni internet. Nezvanično, nije povezano sa RTS-om.

## Android

1. Na telefonu otvori [Releases](../../releases/latest) i preuzmi `slagalica-resavac.apk`.
2. Otvori fajl. Ako telefon pita, dozvoli instalaciju iz pregledača.
3. U aplikaciji dodirni **Uključi plutajuće dugme**, dozvoli prikaz preko drugih aplikacija i snimanje ekrana.
4. Otvori igru i dodirni plavo dugme. Rešenje se pojavi preko igre.

Radi na Androidu 8 i novijem.

## Chrome

1. Preuzmi `slagalica-resavac-chrome.zip` sa [Releases](../../releases/latest) i raspakuj ga.
2. Otvori `chrome://extensions`, uključi **Developer mode**, klikni **Load unpacked** i izaberi folder `slagalica-resavac`.
3. Otvori igru i klikni ikonicu dodatka ili pritisni **Alt+S**.

Dodatak čita tekst sa stranice. Ako je igra nacrtana kao slika, polja popuni ručno.

## Koliko je dobar

Slagalica, Moj broj i Skočko se računaju tačno. Ostale četiri igre AI pogađa iz onoga što je naučio:

| Igra | Tačno iz prve | Među prvih 5 |
|---|---|---|
| Spojnice (parovi) | 110 od 112 | |
| Ko zna zna (4 ponuđena) | 89 od 100 | |
| Korak po korak (svi koraci otvoreni) | 36 od 50 | 44 od 50 |
| Asocijacije (kolona, sva 4 polja) | 97 od 122 | 111 od 122 |

Pitanja (`tools/train/ispit3.txt`) je napisao drugi AI model i nisu iz emisije. Nisu korišćena za trening ni podešavanje, a brojevi su iz prvog prolaza. Na težim kolonama iz `ispit2.txt` tačnih iz prve je oko polovine.

Skočko se ne čita sa ekrana, odgovore igre prepisuješ dodirom.

## Kako uči

AI je treniran na celoj srpskoj Vikipediji: koje reči idu zajedno, koje reči opisuju koji pojam i šta piše u uvodu svakog članka. Uz to je učio iz 250 miliona reči običnog teksta sa interneta, iz baze od oko 6900 pojmova sa asocijacijama i izrazima i oko 5700 činjenica (veći deo je napisao drugi AI model).

Posle toga uči i iz tvojih igara. Kad igra pokaže šta je tačno (zeleno), šta je netačno (crveno) ili otkrije rešenje, to sam primeti i zapamti. Ista pitanja sledeći put zna odmah, a odbijen odgovor više ne nudi. Možeš i sam da dodirneš **Tačno**, **Netačno** ili **Upiši tačno**. U igri Spojnice se ishod ne prepoznaje sam, pa tu dodirni **Tačno**.

Sve zapamćeno ostaje samo na tvom uređaju.

## Privatnost

Na Androidu se ekran čita kad dodirneš dugme, i još najviše minut pošto zatvoriš rešenje, da bi se video ishod. U Chromeu se čita samo stranica na kojoj klikneš ikonicu, dok je panel otvoren. Sve se obrađuje na uređaju. Slika i pitanja se nigde ne šalju. U Android aplikaciji tekst sa slike čita Google ML Kit, koji radi na telefonu, ali Googleu može da šalje podatke o svom radu (ne i sliku).

## Za programere

- `slagalica/` stranica, rešavači i AI (`mozak.js`, `igraj.js`, podaci u `mozak.bin`)
- `android/` aplikacija: `gradle assembleRelease -Pphones`
- `chrome/` dodatak: `python tools/build_chrome.py`
- `tools/train/` trening od početka: skripte redom 1, 2, 2b, 3, 4, opis ulaza je na vrhu svake
- `tests/` `node tests/test_*.js`

## Izvori i licence

`slagalica/words.csv` i `slagalica/mozak.bin` izvedeni su iz ovih izvora i dostupni pod [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/):

- [Vikipedija na srpskom](https://sr.wikipedia.org), autori Vikipedije, CC BY-SA
- [srLex 1.3](http://hdl.handle.net/11356/1233), Nikola Ljubešić, CLARIN.SI, CC BY-SA 4.0
- [fastText vektori](https://fasttext.cc/docs/en/crawl-vectors.html), Grave i dr. 2018, CC BY-SA 3.0
- [CC-100](https://data.statmt.org/cc-100/), tekst sa interneta iz Common Crawl projekta, korišćen samo za statistiku reči
