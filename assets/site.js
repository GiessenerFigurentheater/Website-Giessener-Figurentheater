const $$ = s => [...document.querySelectorAll(s)];

// Mobiles Menü
const menu = document.getElementById("menu");
document.querySelector(".menu-btn")?.addEventListener("click", () => menu.classList.toggle("open"));

// Reiter (Tabs)
function showTab(t) {
  $$(".tab").forEach(b => b.setAttribute("aria-selected", b.dataset.t === t));
  $$(".panel").forEach(p => p.hidden = p.dataset.p !== t);
}
$$(".tab").forEach(b => b.addEventListener("click", () => showTab(b.dataset.t)));

// Anfrageformulare (Buchung, Mietanfrage): Stück aus der URL vorauswählen (?stueck=das-neinhorn)
document.querySelectorAll("form.request").forEach(form => {
  const wanted = new URLSearchParams(location.search).get("stueck");
  const select = form.querySelector("[name=Stueck]");
  if (wanted && select) {
    const opt = [...select.options].find(o => o.dataset.slug === wanted);
    if (opt) select.value = opt.value;
  }
  // Absenden: an den Formular-Dienst (Adresse steht in <body data-formular>), sonst E-Mail-Programm öffnen
  const adresse = document.body.dataset.formular;
  // Spamschutz (Honeypot): verstecktes Feld, das nur Spam-Programme ausfüllen – Fakturus verwirft solche Anfragen
  form.insertAdjacentHTML("beforeend", '<input type="text" name="_hp" style="display:none" tabindex="-1" autocomplete="off" aria-hidden="true">');
  const zusammenfassung = d => [...d].filter(([k]) => !["Datenschutz", "Betreff", "_hp"].includes(k)).map(([k, v]) => `${k}: ${v}`).join("\n");
  const betreff = () => (form.dataset.betreff || "Buchungsanfrage") + ": " + (new FormData(form).get("Einrichtung") || "");
  const perMail = () => {
    const d = new FormData(form);
    const body = zusammenfassung(d);
    location.href = "mailto:info@giessener-figurentheater.de?subject=" + encodeURIComponent(betreff()) + "&body=" + encodeURIComponent(body);
  };
  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (!adresse) return perMail();
    const knopf = form.querySelector("[type=submit]");
    const d = new FormData(form);
    // Fakturus erwartet die Felder name, email und message – alle Angaben stehen zusätzlich gesammelt in message
    d.set("Betreff", betreff());
    d.set("name", d.get("Ansprechperson") || d.get("Einrichtung") || "");
    d.set("email", d.get("E-Mail") || "");
    d.set("message", betreff() + "\n\n" + zusammenfassung(new FormData(form)));
    knopf.disabled = true;
    knopf.textContent = "Wird gesendet …";
    try {
      // Fakturus erlaubt keine Antwort an fremde Seiten (CORS) – „no-cors“ schickt die Anfrage trotzdem zuverlässig ab
      await fetch(adresse, { method: "POST", body: d, mode: "no-cors" });
      form.innerHTML = '<div class="danke full"><h3>Vielen Dank für eure Anfrage!</h3>' +
        '<p>Wir haben eure Nachricht erhalten und melden uns so schnell wie möglich – meist innerhalb von 1–2 Tagen.</p></div>';
      form.scrollIntoView({ block: "center" });
    } catch (fehler) {
      // Klappt das Senden nicht (z. B. keine Verbindung), bleibt der Weg über das E-Mail-Programm
      knopf.disabled = false;
      knopf.textContent = "Erneut senden";
      if (confirm("Die Anfrage konnte gerade nicht gesendet werden. Stattdessen euer E-Mail-Programm mit allen Angaben öffnen?")) perMail();
    }
  });
});

// Wischen auf Handy & Tablet: waagerechte Wischbewegung blättert vor bzw. zurück,
// senkrechtes Wischen scrollt die Seite ganz normal weiter.
const wischen = (el, zurueck, vor) => {
  let x0 = null, y0 = 0;
  el.style.touchAction = "pan-y";
  el.addEventListener("touchstart", ev => { x0 = ev.touches[0].clientX; y0 = ev.touches[0].clientY; }, { passive: true });
  el.addEventListener("touchend", ev => {
    if (x0 === null) return;
    const dx = ev.changedTouches[0].clientX - x0, dy = ev.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) (dx < 0 ? vor : zurueck)();
  }, { passive: true });
};

// Umblättern wie im Buch: Die Bilder liegen als Seiten übereinander, die untere rechte Ecke wird nach links gezogen.
// Der Knick ist die Mittelsenkrechte zwischen Ecke und gezogener Ecke; was rechts davon liegt, wird daran gespiegelt
// und erscheint als Rückseite des Papiers. Rückgabe: lege(pos) mit pos 0 = erste Seite, 0.5 = halb umgeblättert, 1 = zweite …
const buchseiten = (slider, slides) => {
  const RAND = 70; // Breite des Schattens vor der umgeschlagenen Kante
  slider.classList.add("buch");
  const neu = (klasse, z) => {
    const el = document.createElement("div");
    el.className = klasse;
    el.style.zIndex = z;
    el.hidden = true;
    el.setAttribute("aria-hidden", "true");
    slider.append(el);
    return el;
  };
  slides.forEach((s, n) => { s.style.zIndex = -n; });
  const seiten = slides.map((s, n) => {
    const klappe = neu("klappe", 1), papier = document.createElement("div"), glanz = document.createElement("i");
    const bild = s.querySelector("img").cloneNode();
    bild.alt = "";
    papier.append(bild, glanz);
    klappe.append(papier);
    return { s, klappe, papier, glanz, schatten: neu("blattschatten", -n - 1) };
  });

  seiten[seiten.length - 1].schatten.style.opacity = 0.45; // unter dem letzten Bild liegt der helle Seitenbereich

  // Rechteck an der Knicklinie abschneiden; seite = 1: umgeschlagener Teil, -1: liegender Teil
  const schneide = (breite, hoehe, mx, my, nx, ny, seite) => {
    const ecken = [[0, 0], [breite, 0], [breite, hoehe], [0, hoehe]], raus = [];
    const abstand = p => ((p[0] - mx) * nx + (p[1] - my) * ny) * seite;
    ecken.forEach((p, i) => {
      const q = ecken[(i + 1) % 4], a = abstand(p), b = abstand(q);
      if (a >= 0) raus.push(p);
      if ((a > 0 && b < 0) || (a < 0 && b > 0)) raus.push([p[0] + (q[0] - p[0]) * a / (a - b), p[1] + (q[1] - p[1]) * a / (a - b)]);
    });
    return `polygon(${raus.map(p => `${p[0].toFixed(1)}px ${p[1].toFixed(1)}px`).join(",")})`;
  };

  return pos => {
    const B = slider.clientWidth, H = slider.clientHeight, heben = Math.min(H * 0.3, B * 0.25);
    seiten.forEach(({ s, klappe, papier, glanz, schatten }, n) => {
      const roh = Math.min(Math.max(pos - n, 0), 1), t = roh * roh * (3 - 2 * roh);
      const unterwegs = t > 0.0005 && t < 0.9995;
      klappe.hidden = schatten.hidden = !unterwegs;
      s.style.visibility = t >= 0.9995 ? "hidden" : "";
      if (!unterwegs) { s.style.clipPath = ""; return; }
      const cx = B - 2 * B * t, cy = H - heben * Math.sin(Math.PI * t);
      const mx = (B + cx) / 2, my = (H + cy) / 2, weit = Math.hypot(B - cx, H - cy);
      const nx = (B - cx) / weit, ny = (H - cy) / weit, k = 2 * (mx * nx + my * ny);
      const streifen = breite => `translate(${mx}px,${my}px) rotate(${Math.atan2(ny, nx)}rad) translateY(-50%) scaleX(${breite / 100})`;
      s.style.clipPath = schneide(B, H, mx, my, nx, ny, -1);
      klappe.style.width = `${B + RAND}px`;
      papier.style.width = `${B}px`;
      klappe.style.clipPath = schneide(B + RAND, H, mx, my, nx, ny, 1);
      klappe.style.transform = `matrix(${1 - 2 * nx * nx},${-2 * nx * ny},${-2 * nx * ny},${1 - 2 * ny * ny},${k * nx},${k * ny})`;
      glanz.style.transform = streifen(weit / 2);
      schatten.style.transform = streifen(Math.min(weit / 2, B * 0.22) + 10);
    });
  };
};

// Bildershow: Punkte zum Springen, Wischen. Hinter dem Vorhang blättert das Scrollen durch die Bilder (siehe unten);
// nur bei „Bewegung reduzieren“ gibt es stattdessen den Pause-/Start-Knopf für den automatischen Wechsel.
let blaettere = null, scrolleZuBild = null;
const slider = document.querySelector(".slider");
if (slider) {
  const slides = [...slider.querySelectorAll(".slide")];
  const dots = [...slider.querySelectorAll(".slider-dots button")];
  const pauseBtn = slider.querySelector(".slider-pause");
  const ruhig = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const perScroll = !ruhig && !!slider.closest(".vorhang-buehne");
  let aktuell = 0, timer = null, pausiert = ruhig || perScroll;

  const zeige = i => {
    aktuell = (i + slides.length) % slides.length;
    slides.forEach((s, n) => s.classList.toggle("is-active", n === aktuell));
    dots.forEach((d, n) => d.setAttribute("aria-selected", n === aktuell));
  };
  const starte = () => { clearInterval(timer); if (!pausiert) timer = setInterval(() => zeige(aktuell + 1), 6000); };
  const setzePause = p => {
    pausiert = p;
    pauseBtn.textContent = p ? "▶" : "❚❚";
    pauseBtn.setAttribute("aria-label", p ? "Bildershow fortsetzen" : "Bildershow anhalten");
    starte();
  };

  const gehe = n => {
    if (perScroll) scrolleZuBild(Math.min(Math.max(n, 0), slides.length - 1));
    else { zeige(n); starte(); }
  };

  dots.forEach((d, n) => d.addEventListener("click", () => gehe(n)));
  wischen(slider, () => gehe(aktuell - 1), () => gehe(aktuell + 1));
  if (perScroll) {
    pauseBtn.hidden = true;
    const lege = buchseiten(slider, slides);
    blaettere = pos => {
      lege(pos);
      const bild = Math.min(Math.round(pos), slides.length - 1);
      if (bild !== aktuell) zeige(bild);
      // Mit dem letzten Bild verschwinden auch Punkte & Fotonachweis; danach gibt die Bühne den Bereich darunter frei
      slider.style.setProperty("--ende", Math.max(pos - slides.length + 1, 0).toFixed(3));
      slider.style.visibility = pos >= slides.length - 0.001 ? "hidden" : "";
    };
  } else {
    pauseBtn.addEventListener("click", () => setzePause(!pausiert));
    slider.addEventListener("mouseenter", () => clearInterval(timer));
    slider.addEventListener("mouseleave", starte);
    setzePause(pausiert);
  }
}

// Galerie: Foto groß anzeigen, mit Pfeiltasten oder Wischen blättern, Esc schließt
const lbLinks = [...document.querySelectorAll("a[data-lightbox]")];
if (lbLinks.length) {
  const lb = document.createElement("div");
  lb.className = "lightbox";
  lb.hidden = true;
  lb.setAttribute("role", "dialog");
  lb.setAttribute("aria-label", "Foto-Ansicht");
  lb.innerHTML = '<figure style="margin:0"><img alt=""><p></p></figure>' +
    '<button class="lb-close" aria-label="Schließen">✕</button>' +
    '<button class="lb-prev" aria-label="Vorheriges Foto">‹</button><button class="lb-next" aria-label="Nächstes Foto">›</button>';
  document.body.append(lb);
  const img = lb.querySelector("img"), txt = lb.querySelector("p");
  let i = 0;
  const zeige = n => {
    i = (n + lbLinks.length) % lbLinks.length;
    const a = lbLinks[i], klein = a.querySelector("img");
    img.src = a.href;
    img.alt = klein.alt;
    txt.textContent = a.parentElement.querySelector("figcaption")?.textContent || "";
    lb.hidden = false;
  };
  lbLinks.forEach((a, n) => a.addEventListener("click", ev => { ev.preventDefault(); zeige(n); }));
  lb.querySelector(".lb-close").onclick = () => lb.hidden = true;
  lb.querySelector(".lb-prev").onclick = () => zeige(i - 1);
  lb.querySelector(".lb-next").onclick = () => zeige(i + 1);
  lb.addEventListener("click", ev => { if (ev.target === lb) lb.hidden = true; });
  wischen(lb, () => zeige(i - 1), () => zeige(i + 1));
  document.addEventListener("keydown", ev => {
    if (lb.hidden) return;
    if (ev.key === "Escape") lb.hidden = true;
    if (ev.key === "ArrowLeft") zeige(i - 1);
    if (ev.key === "ArrowRight") zeige(i + 1);
  });
}

// Google-Bewertungen: wechseln alle 8 Sekunden, Pfeile, Punkte und Wischen zum Blättern
const reviewBox = document.querySelector(".review-slider");
if (reviewBox) {
  const items = [...reviewBox.querySelectorAll(".review")];
  const dots = [...reviewBox.querySelectorAll(".review-dots button")];
  const ruhig = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let n = 0, t = null;
  const zeige = i => {
    n = (i + items.length) % items.length;
    items.forEach((r, k) => r.classList.toggle("is-active", k === n));
    dots.forEach((d, k) => d.setAttribute("aria-selected", k === n));
  };
  const los = () => { clearInterval(t); if (!ruhig && items.length > 1) t = setInterval(() => zeige(n + 1), 8000); };
  reviewBox.querySelector(".review-prev").addEventListener("click", () => { zeige(n - 1); los(); });
  reviewBox.querySelector(".review-next").addEventListener("click", () => { zeige(n + 1); los(); });
  dots.forEach((d, k) => d.addEventListener("click", () => { zeige(k); los(); }));
  reviewBox.addEventListener("mouseenter", () => clearInterval(t));
  reviewBox.addEventListener("mouseleave", los);
  wischen(reviewBox, () => { zeige(n - 1); los(); }, () => { zeige(n + 1); los(); });
  los();
}

// Galerie-Wand, Startseiten-Vorschau & Stück-Kacheln: Kacheln wackeln kurz, sobald sie beim Scrollen ins Bild kommen
document.querySelectorAll(".wand, .mosaic, .plays").forEach(wand => {
  if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const kacheln = [...wand.querySelectorAll("figure, .play")];
  wand.classList.add("bereit");
  const beob = new IntersectionObserver(eintraege => {
    let reihe = 0;
    eintraege.forEach(e => {
      if (e.isIntersecting) {
        e.target.style.setProperty("--verz", `${(reihe++ % 6) * 0.08}s`);
        e.target.classList.add("sichtbar");
      } else if (e.boundingClientRect.top > 0) {
        // Beim Zurückscrollen nach oben wieder zurücksetzen, damit es beim nächsten Mal erneut wackelt
        e.target.classList.remove("sichtbar");
      }
    });
  }, { threshold: 0.15 });
  kacheln.forEach(k => beob.observe(k));
});

// KULTURzelt: Zelt-Fotos durchwischen – Pfeile, Punkte und Wischen
document.querySelectorAll(".karussell").forEach(k => {
  const spur = k.querySelector(".spur");
  const punkte = [...k.querySelectorAll(".k-punkte button")];
  const prev = k.querySelector(".k-prev"), next = k.querySelector(".k-next");
  const aktuell = () => Math.round(spur.scrollLeft / spur.clientWidth);
  const gehe = n => spur.scrollTo({ left: n * spur.clientWidth });
  const markiere = () => {
    const n = aktuell();
    punkte.forEach((p, i) => p.setAttribute("aria-current", i === n));
    prev.disabled = n === 0;
    next.disabled = n === punkte.length - 1;
  };
  prev.addEventListener("click", () => gehe(aktuell() - 1));
  next.addEventListener("click", () => gehe(aktuell() + 1));
  punkte.forEach((p, i) => p.addEventListener("click", () => gehe(i)));
  spur.addEventListener("keydown", ev => {
    if (ev.key === "ArrowRight") { gehe(aktuell() + 1); ev.preventDefault(); }
    if (ev.key === "ArrowLeft") { gehe(aktuell() - 1); ev.preventDefault(); }
  });
  spur.addEventListener("scroll", () => requestAnimationFrame(markiere), { passive: true });
  markiere();
});

// Startseite: Samtvorhang öffnet sich beim Scrollen. --auf läuft von 0 (zu) bis 1 (offen);
// die Bildershow bleibt dabei stehen (sticky). Danach blättert das Weiterscrollen durch die Bilder,
// auch das letzte – darunter liegt schon der nächste Bereich (.unter-buch), erst dann läuft die Seite weiter.
// Strecken in Bildschirmhöhen (Höhe der Bühne: style.css).
const buehne = document.querySelector(".vorhang-buehne");
if (buehne && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const kopf = document.querySelector("header.top");
  const setzeKopf = () => document.documentElement.style.setProperty("--kopf", `${kopf ? kopf.offsetHeight : 0}px`);
  const anzahl = buehne.querySelectorAll(".slide").length;
  const VORHANG = 0.8, HALTEN = 0.25, BLAETTERN = 0.6;
  buehne.style.setProperty("--bilder", anzahl);
  // Scrollweg in Pixeln: gescrollt = seit Beginn der Bühne, vorhang = bis ganz offen, halten/blaettern = je Bild
  const messlatte = document.createElement("div");
  messlatte.style.cssText = "position:absolute;width:0;height:100svh;visibility:hidden";
  buehne.append(messlatte);
  const masse = () => {
    const hoehe = messlatte.offsetHeight;
    return { gescrollt: (kopf ? kopf.offsetHeight : 0) - buehne.getBoundingClientRect().top, vorhang: hoehe * VORHANG, halten: hoehe * HALTEN, blaettern: hoehe * BLAETTERN };
  };
  scrolleZuBild = n => {
    const m = masse();
    scrollBy({ top: m.vorhang + n * (m.halten + m.blaettern) + m.halten / 2 - m.gescrollt, behavior: "smooth" });
  };
  // Die Seite folgt dem Scrollen leicht verzögert – so blättert sie auch bei ruckigen Mausrädern weich
  let pos = null, ziel = 0, zuletzt = 0, laeuft = false;
  const folge = jetzt => {
    pos += (ziel - pos) * (1 - Math.exp(-Math.min(jetzt - zuletzt, 60) / 110));
    zuletzt = jetzt;
    laeuft = Math.abs(ziel - pos) > 0.001;
    if (!laeuft) pos = ziel;
    blaettere(pos);
    if (laeuft) requestAnimationFrame(folge);
  };
  let geplant = false;
  const oeffne = () => {
    geplant = false;
    const m = masse();
    const roh = Math.min(Math.max(m.gescrollt / m.vorhang, 0), 1);
    if (blaettere) {
      ziel = 0;
      for (let n = 0; n < anzahl; n++) {
        ziel += Math.min(Math.max((m.gescrollt - m.vorhang - m.halten - n * (m.halten + m.blaettern)) / m.blaettern, 0), 1);
      }
      if (pos === null) pos = ziel;
      if (!laeuft) { laeuft = true; zuletzt = performance.now(); requestAnimationFrame(folge); }
    }
    const auf = roh * roh * (3 - 2 * roh); // sanft beschleunigen und abbremsen
    buehne.style.setProperty("--auf", auf.toFixed(4));
  };
  const plane = () => { if (!geplant) { geplant = true; requestAnimationFrame(oeffne); } };
  setzeKopf();
  oeffne();
  addEventListener("scroll", plane, { passive: true });
  addEventListener("resize", () => { setzeKopf(); plane(); });
}

// Terminkacheln (Startseite, „Termine & Tickets“, Stückseiten): Kacheln fliegen beim Scrollen abwechselnd von links und rechts herein
document.querySelectorAll(".events").forEach(liste => {
  if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  liste.classList.add("einflug");
  const beob = new IntersectionObserver(eintraege => {
    eintraege.forEach(e => {
      if (e.isIntersecting) e.target.classList.add("sichtbar");
      else if (e.boundingClientRect.top > 0) e.target.classList.remove("sichtbar"); // beim Zurückscrollen erneut einfliegen
    });
  }, { threshold: 0.2 });
  liste.querySelectorAll(".ev").forEach(k => beob.observe(k));
});
