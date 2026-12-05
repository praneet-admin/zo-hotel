/* ==========================================================================
   Zo Hotel Goa — booking page behavior
   1. helpers (AP dates, money, numbers under ten as words)
   2. the booking: one confirmed stay, kept in this browser
   3. price breakdown and what is included
   4. room tour with keyboard-reachable markers
   5. change dates (with the peak-date charge) and find other rooms
   6. Part A: the cancel prompt, the only place cancellation is discussed
   7. arrival details for the free pickup
   No framework, no build step.
   ========================================================================== */
(function () {
  'use strict';

  /* 1. helpers ------------------------------------------------------------ */
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  function word (n) { return n < 10 ? WORDS[n] : String(n); }
  function cap (s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function money (n) { return '₹' + Math.round(n).toLocaleString('en-IN'); }
  var AP = ['Jan.', 'Feb.', 'March', 'April', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function apDate (d, withYear) { return AP[d.getMonth()] + ' ' + d.getDate() + (withYear === false ? '' : ', ' + d.getFullYear()); }
  function dayDate (d, withYear) { return DAYS[d.getDay()] + ', ' + apDate(d, withYear); }
  function apRange (a, b) {
    if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) return AP[a.getMonth()] + ' ' + a.getDate() + '–' + b.getDate() + ', ' + a.getFullYear();
    if (a.getFullYear() === b.getFullYear()) return apDate(a, false) + '–' + apDate(b);
    return apDate(a) + '–' + apDate(b);
  }
  function addDays (d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function nights (a, b) { return Math.round((b - a) / 86400000); }
  function iso (d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function day (s) { return new Date(s + 'T00:00:00'); }
  function $ (id) { return document.getElementById(id); }
  function guestsText (a, c) {
    var t = word(a) + (a === 1 ? ' adult' : ' adults');
    if (c) t += ', ' + word(c) + (c === 1 ? ' child' : ' children');
    return cap(t);
  }

  /* 2. the booking ---------------------------------------------------------- */
  var ROOMS = {
    garden: { name: 'Deluxe Garden Room', rate: 7500,  cap: 2, no: 'Room 108', size: '38 m²', beds: 'King bed',
              img: '../zo-assets/room-goa-garden.jpg', perks: ['Private garden patio with a hammock', 'Outdoor rain shower'] },
    resort: { name: 'Sea View Room',      rate: 13500, cap: 3, no: 'Room 214', size: '44 m²', beds: 'King bed and child sofa bed',
              img: '../zo-assets/room-resort.jpg', perks: ['Child sofa bed, made up before you arrive', 'Private sunset terrace'] },
    suite:  { name: 'Beach Pool Villa',   rate: 18500, cap: 4, no: 'Villa 3',  size: '96 m²', beds: 'King bed and sofa bed',
              img: '../zo-assets/room-goa-villa.jpg', perks: ['Your own private pool', 'A butler for your stay'] }
  };
  var DEFAULT = { ref: 'ZO-GOA-4821', room: 'resort', adults: 2, children: 1, inDate: '2027-02-15', outDate: '2027-02-18',
                  fee: 0, feeWhy: '', status: 'confirmed', ledger: [{ on: '2026-12-02', amt: 40500 }], arrival: null };
  var KEY = 'zo-booking-v2';
  var B;
  try { B = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { B = null; }
  if (!B || !B.ref || !B.ledger) B = JSON.parse(JSON.stringify(DEFAULT));
  function save () { try { localStorage.setItem(KEY, JSON.stringify(B)); } catch (e) {} }
  function snapshot () { return JSON.parse(JSON.stringify(B)); }

  // Availability model: Dec. 24 – Jan. 2 and December/January weekends are full.
  function nightFull (d) {
    var m = d.getMonth(), wd = d.getDay(), dt = d.getDate();
    if ((m === 11 && dt >= 24) || (m === 0 && dt <= 2)) return true;
    return (m === 11 || m === 0) && (wd === 5 || wd === 6);
  }
  // Moving into peak dates adds 20% to those nights; the reason is always named.
  var PEAK_RATE = 0.2;
  var PEAKS = [
    { name: 'Christmas and New Year',       from: new Date(2026, 11, 20), to: new Date(2027, 0, 5) },
    { name: 'the Republic Day weekend',     from: new Date(2027, 0, 23),  to: new Date(2027, 0, 26) },
    { name: 'Goa Carnival',                 from: new Date(2027, 1, 6),   to: new Date(2027, 1, 9) },
    { name: 'Eid-ul-Fitr',                  from: new Date(2027, 2, 8),   to: new Date(2027, 2, 10) },
    { name: 'Holi and Shigmo',              from: new Date(2027, 2, 20),  to: new Date(2027, 2, 22) },
    { name: 'the Easter weekend',           from: new Date(2027, 2, 26),  to: new Date(2027, 2, 28) },
    { name: 'the summer school holidays',   from: new Date(2027, 4, 1),   to: new Date(2027, 5, 6) },
    { name: 'the Independence Day weekend', from: new Date(2027, 7, 13),  to: new Date(2027, 7, 15) },
    { name: 'Dussehra',                     from: new Date(2027, 9, 2),   to: new Date(2027, 9, 10) },
    { name: 'Diwali',                       from: new Date(2027, 9, 27),  to: new Date(2027, 10, 1) },
    { name: 'Christmas and New Year',       from: new Date(2027, 11, 20), to: new Date(2028, 0, 5) }
  ];
  function peakIn (a, b) {
    var out = { nights: 0, names: [] };
    for (var x = new Date(a); x < b; x = addDays(x, 1)) {
      PEAKS.forEach(function (p) { if (x >= p.from && x <= p.to) { out.nights++; if (out.names.indexOf(p.name) < 0) out.names.push(p.name); } });
    }
    return out;
  }

  function calc (b) {
    b = b || B;
    var r = ROOMS[b.room], a = day(b.inDate), o = day(b.outDate), n = nights(a, o);
    return { r: r, a: a, o: o, n: n, rooms: r.rate * n, total: r.rate * n + (b.fee || 0), guests: b.adults + b.children };
  }

  function paidSum () { return B.ledger.reduce(function (s, l) { return s + l.amt; }, 0); }
  // Any change settles against what was already paid, so the card always adds up.
  function settle () { var d = calc().total - paidSum(); if (d) B.ledger.push({ on: iso(new Date()), amt: d }); }

  /* 3. render ----------------------------------------------------------------- */
  function render () {
    var c = calc(), r = c.r;
    document.querySelectorAll('[data-ref]').forEach(function (e) { e.textContent = B.ref; });
    $('stripIn').textContent = dayDate(c.a, false);
    $('stripOut').textContent = dayDate(c.o, false);
    $('stripRoom').textContent = r.name;
    $('stripGuests').textContent = guestsText(B.adults, B.children);
    $('factIn').textContent = dayDate(c.a);
    $('factOut').textContent = dayDate(c.o);
    $('factRoom').textContent = r.name;
    $('factRoomNo').textContent = r.no + ' · ' + r.size;
    $('factGuests').textContent = guestsText(B.adults, B.children);
    $('factBeds').textContent = r.beds;

    var incl = ['Breakfast for every guest, every morning'];
    if (c.n >= 3) incl.push('Pickup from the airport, station or bus stand');
    incl = incl.concat(B.children ? ['Daycare for kids with trained staff'] : [], r.perks, ['Lagoon pool and beach cinema evenings']);
    $('inclList').innerHTML = incl.map(function (t) { return '<li>' + t + '</li>'; }).join('');

    var rows = '';
    for (var x = new Date(c.a); x < c.o; x = addDays(x, 1)) {
      rows += '<tr><th scope="row">' + dayDate(x, false) + '<small>' + r.name + ', one night</small></th><td>' + money(r.rate) + '</td></tr>';
    }
    if (B.fee) rows += '<tr class="is-peak"><th scope="row">Peak-date charge<small>' + cap(B.feeWhy) + ', 20% on those nights</small></th><td>' + money(B.fee) + '</td></tr>';
    $('priceRows').innerHTML = rows;
    $('priceTotal').textContent = money(c.total);

    var off = B.status !== 'confirmed';
    var pill = $('resStatus');
    pill.className = 'pill' + (B.status === 'canceled' ? ' pill--off' : B.status === 'credit' ? ' pill--credit' : '');
    pill.textContent = B.status === 'canceled' ? 'Canceled' : B.status === 'credit' ? 'Kept as Zo credit' : 'Confirmed';
    $('heroStatus').textContent = pill.textContent;
    var lines = B.ledger.map(function (l, i) {
      var on = apDate(day(l.on));
      if (l.amt >= 0) return (i === 0 ? 'Paid ' + money(l.amt) : money(l.amt) + ' more paid') + ' on ' + on;
      return money(-l.amt) + ' back to card ending 4242 on ' + on;
    });
    if (B.status === 'credit') lines.push(money(paidSum()) + ' held as Zo credit until ' + apDate(addDays(new Date(), 365)) + ', at Zo Hotel Goa or Mumbai');
    lines.push('Card ending 4242 \u00b7 Demo payment, no real money moves');
    $('pricePaid').innerHTML = lines.map(function (l) { return '<span>' + l + '</span>'; }).join('');
    $('resActs').hidden = off; $('cancelOpen').hidden = off; $('resRestore').hidden = !off;

    $('tourLede').textContent = B.room === 'resort'
      ? 'Every image shows the Sea View Room you booked. Choose a space, then tap the markers to see what is there.'
      : 'Your booking is now for a ' + r.name + '. The tour shows the Sea View Room; open Find Other Rooms to compare.';

    renderArrival();
  }

  /* 4. room tour ---------------------------------------------------------------- */
  var TOUR = [
    { t: 'Bedroom', img: 'tour-bedroom.jpg', d: 'Arched doors open straight onto the terrace and the sea.',
      alt: 'The Sea View Room bedroom: a king bed, arched glass doors and palms with the sea beyond',
      spots: [{ x: 20, y: 74, h: 'King bed', p: 'Pressed cotton linen, changed daily. Extra pillows on request.' },
              { x: 62, y: 34, h: 'Sea-facing doors', p: 'Floor-to-ceiling and fully opening, so the breeze comes in.' },
              { x: 88, y: 64, h: 'Reading chair', p: 'A quiet corner with a lamp, by the terrace doors.', side: 'r' }] },
    { t: 'Bathroom', img: 'tour-bath.jpg', d: 'A deep tub by the window, and a separate rain shower.',
      alt: 'The bathroom: a freestanding tub by a window with palms and sea, a glass rain shower and a teak double vanity',
      spots: [{ x: 72, y: 80, h: 'Freestanding tub', p: 'Set by the window, with a view of the palms and the sea.', side: 'r' },
              { x: 47, y: 40, h: 'Rain shower', p: 'Walk-in, behind clear glass, with a hand shower for children.' },
              { x: 22, y: 60, h: 'Double vanity', p: 'Two basins, so mornings run on time. Towels for every guest.', side: 'l' }] },
    { t: 'Sunset terrace', img: 'tour-terrace.jpg', d: 'Your private terrace faces west, so the sun sets in front of you.',
      alt: 'A private terrace at sunset: a teak table with drinks, two loungers, palms and the sea',
      spots: [{ x: 40, y: 40, h: 'West-facing view', p: 'The sun sets straight ahead over the Arabian Sea.' },
              { x: 52, y: 80, h: 'Table for three', p: 'Room service can bring dinner out here.', low: false },
              { x: 88, y: 66, h: 'Two loungers', p: 'Cushioned and shaded by the roof in the afternoon.', side: 'r' }] },
    { t: 'Child’s corner', img: 'tour-kids.jpg', d: 'The sofa becomes a proper bed, made up before you arrive.',
      alt: 'A sofa made up as a child’s bed with a soft toy, a kids’ bathrobe, a lamp and picture books by the window',
      spots: [{ x: 50, y: 78, h: 'Child sofa bed', p: 'Made up with fresh linen and a kids’ bathrobe.' },
              { x: 73, y: 60, h: 'Picture books', p: 'A small shelf of books for bedtime, in English and Konkani.', side: 'r' },
              { x: 10, y: 38, h: 'Reading lamp', p: 'Soft light for stories without waking anyone.', side: 'l' }] }
  ];
  var tourI = 0;
  function tourTabs () {
    $('tourTabs').innerHTML = TOUR.map(function (s, i) {
      return '<button class="tour__tab" type="button" role="tab" id="tt' + i + '" aria-controls="tourStage" aria-selected="' + (i === tourI) + '" tabindex="' + (i === tourI ? 0 : -1) + '">' + s.t + '</button>';
    }).join('');
    $('tourThumbs').innerHTML = TOUR.map(function (s, i) {
      return '<button type="button" tabindex="-1" data-i="' + i + '" class="' + (i === tourI ? 'is-on' : '') + '"><img src="../zo-assets/' + s.img + '" alt="" loading="lazy"></button>';
    }).join('');
  }
  function tourShow (i, focusTab) {
    tourI = (i + TOUR.length) % TOUR.length;
    var s = TOUR[tourI], img = $('tourImg');
    img.classList.add('is-fading');
    setTimeout(function () {
      img.src = '../zo-assets/' + s.img; img.alt = s.alt;
      img.onload = function () { img.classList.remove('is-fading'); };
      if (img.complete) img.classList.remove('is-fading');
    }, reduce.matches ? 0 : 220);
    $('tourN').textContent = '0' + (tourI + 1) + ' / 0' + TOUR.length;
    $('tourTitle').textContent = s.t;
    $('tourText').textContent = s.d;
    $('tourSpots').innerHTML = s.spots.map(function (p, k) {
      var cls = 'spot' + (p.y < 45 ? ' spot--low' : '') + (p.side ? ' spot--' + p.side : '');
      return '<div class="' + cls + '" style="left:' + p.x + '%;top:' + p.y + '%"><button class="spot__b" type="button" aria-expanded="false" aria-controls="sc' + k + '" aria-label="' + p.h + '">+</button>' +
             '<div class="spot__card" id="sc' + k + '" hidden><b>' + p.h + '</b>' + p.p + '</div></div>';
    }).join('');
    $('tourStage').setAttribute('aria-labelledby', 'tt' + tourI);
    tourTabs();
    if (focusTab) $('tt' + tourI).focus();
  }
  $('tourTabs').addEventListener('click', function (e) { var b = e.target.closest('[role="tab"]'); if (b) tourShow(+b.id.slice(2)); });
  $('tourTabs').addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') { e.preventDefault(); tourShow(tourI + 1, true); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); tourShow(tourI - 1, true); }
  });
  $('tourThumbs').addEventListener('click', function (e) { var b = e.target.closest('[data-i]'); if (b) tourShow(+b.dataset.i); });
  $('tourPrev').addEventListener('click', function () { tourShow(tourI - 1); });
  $('tourNext').addEventListener('click', function () { tourShow(tourI + 1); });
  $('tourSpots').addEventListener('click', function (e) {
    var b = e.target.closest('.spot__b'); if (!b) return;
    var open = b.getAttribute('aria-expanded') === 'true';
    document.querySelectorAll('.spot__b').forEach(function (o) { o.setAttribute('aria-expanded', 'false'); $(o.getAttribute('aria-controls')).hidden = true; });
    if (!open) { b.setAttribute('aria-expanded', 'true'); $(b.getAttribute('aria-controls')).hidden = false; }
  });
  // Swipe between spaces on touch screens.
  (function () {
    var x0 = null, st = $('tourStage');
    st.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    st.addEventListener('touchend', function (e) {
      if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 50) tourShow(tourI + (dx < 0 ? 1 : -1));
    });
  }());

  /* sheets ------------------------------------------------------------------- */
  var opener = null;
  function openSheet (id) {
    opener = document.activeElement;
    var s = $(id); s.hidden = false; document.body.style.overflow = 'hidden';
    var f = s.querySelector('input,button:not(.sheet__x)'); if (f) f.focus();
  }
  function closeSheet (id) {
    var s = id ? $(id) : document.querySelector('.sheet:not([hidden])'); if (!s) return;
    s.hidden = true; document.body.style.overflow = '';
    if (opener && opener.focus) opener.focus();
  }
  document.querySelectorAll('.sheet').forEach(function (s) {
    s.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', function () { closeSheet(s.id); }); });
  });
  document.addEventListener('keydown', function (e) {
    var s = document.querySelector('.sheet:not([hidden])'); if (!s) return;
    if (e.key === 'Escape') { closeSheet(s.id); return; }
    if (e.key !== 'Tab') return;
    var f = Array.prototype.filter.call(s.querySelectorAll('button,input,a[href]'), function (x) { return x.offsetParent !== null && !x.disabled; });
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });
  document.querySelectorAll('[data-open]').forEach(function (b) {
    b.addEventListener('click', function () { if (b.dataset.open === 'datesSheet') openDates(); else openRooms(); });
  });
  function flashCard () {
    var c = $('resCard'); c.classList.remove('is-flash'); void c.offsetWidth; c.classList.add('is-flash');
  }
  function goTo (id) { $(id).scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth' }); }

  /* 5a. change dates ----------------------------------------------------------- */
  var cdIn = $('cdIn'), cdOut = $('cdOut');
  var pendingDates = null;
  function openDates () {
    var c = calc(), lock = addDays(c.a, -3);
    cdIn.value = B.inDate; cdOut.value = B.outDate;
    var tmr = addDays(new Date(), 1); cdIn.min = iso(tmr); cdOut.min = iso(addDays(tmr, 1));
    if (new Date() > lock) { $('cdNote').textContent = 'Dates can be changed up to 72 hours before check-in. Call the front desk on +91 832 400 0200 and we will help.'; $('cdConfirm').disabled = true; }
    if (new Date() <= lock) previewDates();
    openSheet('datesSheet');
  }
  function previewDates () {
    var note = $('cdNote'), ok = $('cdConfirm'), tbl = $('cdTable');
    note.className = 'sheet__note'; ok.disabled = true; tbl.hidden = true; pendingDates = null;
    if (cdIn.value && (!cdOut.value || cdOut.value <= cdIn.value)) cdOut.value = iso(addDays(day(cdIn.value), 1));
    if (cdIn.value) cdOut.min = iso(addDays(day(cdIn.value), 1));
    if (!cdIn.value || !cdOut.value) { note.textContent = 'Choose both dates.'; return; }
    var a = day(cdIn.value), o = day(cdOut.value), n = nights(a, o);
    if (cdIn.value === B.inDate && cdOut.value === B.outDate) { note.textContent = 'These are your current dates. Choose new ones to see the price.'; return; }
    if (n > 14) { note.textContent = 'Stays can be up to 14 nights. Choose an earlier check-out date.'; return; }
    for (var x = new Date(a); x < o; x = addDays(x, 1)) if (nightFull(x)) { note.textContent = apDate(x) + ' is fully booked. Try nearby dates.'; return; }
    var r = ROOMS[B.room], pk = peakIn(a, o), fee = Math.round(r.rate * pk.nights * PEAK_RATE), cur = calc().total;
    var nt = r.rate * n + fee, d = nt - cur, why = pk.names.join(' and ');
    var rows = '<tr><th scope="row">Current total</th><td>' + money(cur) + '</td></tr>' +
      '<tr><th scope="row">New nights<small>' + cap(word(n)) + (n === 1 ? ' night' : ' nights') + ' × ' + money(r.rate) + '</small></th><td>' + money(r.rate * n) + '</td></tr>' +
      (fee ? '<tr class="is-peak"><th scope="row">Peak-date charge<small>' + cap(why) + ', 20% on ' + word(pk.nights) + (pk.nights === 1 ? ' night' : ' nights') + '</small></th><td>' + money(fee) + '</td></tr>' : '') +
      '<tr><th scope="row">New total</th><td>' + money(nt) + '</td></tr>' +
      '<tr class="is-diff"><th scope="row">' + (d > 0 ? 'You pay' : d < 0 ? 'Back to your card' : 'Difference') + '</th><td>' + (d ? money(Math.abs(d)) : money(0)) + '</td></tr>';
    $('cdRows').innerHTML = rows; tbl.hidden = false;
    if (fee) {
      note.className = 'sheet__note is-peak';
      note.textContent = apRange(a, o) + ' includes ' + word(pk.nights) + (pk.nights === 1 ? ' night' : ' nights') + ' during ' + why + ', our busiest time, when demand is highest and rooms are limited. Moving a booking into peak dates adds 20% to those nights.';
    } else note.textContent = apRange(a, o) + ' has rooms. You pay the rate for these nights. Nothing changes until you confirm.';
    ok.disabled = false; pendingDates = { a: cdIn.value, o: cdOut.value, fee: fee, why: why };
  }
  cdIn.addEventListener('change', previewDates); cdOut.addEventListener('change', previewDates);
  $('cdConfirm').addEventListener('click', function () {
    if (!pendingDates) return;
    var before = snapshot();
    B.inDate = pendingDates.a; B.outDate = pendingDates.o; B.fee = pendingDates.fee; B.feeWhy = pendingDates.why;
    settle(); save(); render(); closeSheet('datesSheet'); goTo('booking'); flashCard();
    var c = calc();
    toast('Dates changed to ' + apRange(c.a, c.o) + '. Your new total is ' + money(c.total) + (B.fee ? ', including the peak-date charge for ' + B.feeWhy : '') + '.',
      function () { B = before; save(); render(); });
  });

  /* 5b. find other rooms -------------------------------------------------------- */
  var pick = null, gA = 2, gC = 1;
  function openRooms (opts) {
    opts = opts || {};
    gA = opts.adults != null ? opts.adults : B.adults; gC = opts.children != null ? opts.children : B.children;
    pick = opts.room || B.room;
    drawRooms(); openSheet('roomSheet');
  }
  function drawRooms () {
    $('gAdults').textContent = gA; $('gChildren').textContent = gC;
    var g = gA + gC, n = calc().n, curTotal = calc().total;
    if (ROOMS[pick].cap < g) pick = Object.keys(ROOMS).filter(function (k) { return ROOMS[k].cap >= g; })[0] || pick;
    $('roomOpts').innerHTML = Object.keys(ROOMS).map(function (k) {
      var r = ROOMS[k], fits = r.cap >= g, t = r.rate * n + feeFor(k), d = t - curTotal;
      return '<button type="button" class="ropt" role="radio" data-k="' + k + '" aria-checked="' + (k === pick) + '"' + (fits ? '' : ' aria-disabled="true"') + '>' +
        '<img src="' + r.img + '" alt="" loading="lazy">' +
        '<div><b>' + r.name + (k === B.room ? '<span class="ropt__tag">Current room</span>' : '') + '</b><small>' + r.size + ' · sleeps ' + word(r.cap) + ' · ' + money(r.rate) + ' a night</small>' +
        (fits ? '' : '<small>Sleeps ' + word(r.cap) + '; your booking would have ' + word(g) + ' guests.</small>') + '</div>' +
        '<strong>' + money(t) + '<span>' + (k === B.room ? 'your total' : d > 0 ? '+' + money(d) + ' for ' + word(n) + ' nights' : '−' + money(-d) + ' for ' + word(n) + ' nights') + '</span></strong></button>';
    }).join('');
    var changed = pick !== B.room || gA !== B.adults || gC !== B.children, fitsPick = ROOMS[pick].cap >= g;
    $('rsConfirm').disabled = !changed || !fitsPick;
    $('rsNote').textContent = !fitsPick ? 'No room sleeps ' + word(g) + ' guests. Call the front desk and we will arrange two rooms side by side.'
      : changed ? 'Your dates stay the same. The new total is ' + money(ROOMS[pick].rate * n + feeFor(pick)) + '. Nothing changes until you confirm.' : '';
  }
  function feeFor (k) { var pk = peakIn(day(B.inDate), day(B.outDate)); return B.fee ? Math.round(ROOMS[k].rate * pk.nights * PEAK_RATE) : 0; }
  $('roomOpts').addEventListener('click', function (e) {
    var b = e.target.closest('.ropt'); if (!b || b.getAttribute('aria-disabled') === 'true') return;
    pick = b.dataset.k; drawRooms();
  });
  document.querySelectorAll('[data-g]').forEach(function (b) {
    b.addEventListener('click', function () {
      var d = +b.dataset.d;
      if (b.dataset.g === 'adults') gA = Math.min(4, Math.max(1, gA + d)); else gC = Math.min(3, Math.max(0, gC + d));
      drawRooms();
    });
  });
  $('rsConfirm').addEventListener('click', function () {
    var before = snapshot();
    B.room = pick; B.adults = gA; B.children = gC; B.fee = feeFor(pick);
    settle(); save(); render(); closeSheet('roomSheet'); goTo('booking'); flashCard();
    toast('Your booking is now for a ' + ROOMS[B.room].name + ', ' + guestsText(B.adults, B.children).toLowerCase() + '. New total ' + money(calc().total) + '.',
      function () { B = before; save(); render(); });
  });

  /* 6. Part A: the cancel prompt ---------------------------------------------- */
  // Each reason gets a real answer. The same verb runs through the heading,
  // the message and the button (style guide §12a).
  function reasons () {
    var c = calc(), g = c.guests;
    var smaller = Object.keys(ROOMS).filter(function (k) { return ROOMS[k].cap >= g - 1 && ROOMS[k].rate < c.r.rate; })
      .sort(function (x, y) { return ROOMS[y].rate - ROOMS[x].rate; })[0];
    return [
      { k: 'price', l: 'We found a lower price elsewhere', h: 'Compare what’s included',
        m: 'Your ' + money(c.total) + ' covers ' + word(c.n) + ' nights in a ' + c.r.name + ', breakfast for every guest' + (c.n >= 3 ? ', pickup on arrival' : '') + (B.children ? ' and daycare for the kids' : '') + '. Compare what’s included in the other price before you decide.',
        b: 'Compare What’s Included', go: function () { closeSheet('cancelSheet'); goTo('booking'); flashCard(); } },
      { k: 'room', l: 'We’re not sure the room will suit us', h: 'See your room first',
        m: 'See the bedroom, bathroom, terrace and child’s corner of the room you booked. If it isn’t right, you can move to another room for the same dates.',
        b: 'See My Room', go: function () { closeSheet('cancelSheet'); goTo('room'); } },
      { k: 'dates', l: 'Our dates have moved', h: 'Change your dates instead',
        m: 'Change your dates up to 72 hours before check-in and pay the rate for the new nights. Moving into peak dates, such as Diwali or Christmas and New Year, adds 20% to those nights.',
        b: 'Change My Dates', go: function () { closeSheet('cancelSheet'); openDates(); } },
      g > 1 && smaller
        ? { k: 'fewer', l: 'Fewer of us are coming', h: 'Change your room instead',
            m: 'Change your room to a ' + ROOMS[smaller].name + '. It fits ' + word(g - 1) + ' guests and costs ' + money((c.r.rate - ROOMS[smaller].rate) * c.n) + ' less for your ' + word(c.n) + ' nights.',
            b: 'Change My Room', go: function () { closeSheet('cancelSheet'); openRooms({ adults: B.adults > 1 ? B.adults - 1 : B.adults, children: B.adults > 1 ? B.children : Math.max(0, B.children - 1), room: smaller }); } }
        : { k: 'fewer', l: 'Fewer of us are coming', h: 'Update your guests instead',
            m: 'Your room is already the best fit for a smaller group. Update your guests so we prepare the right number of keys and breakfast places.',
            b: 'Update My Guests', go: function () { closeSheet('cancelSheet'); openRooms({}); } },
      { k: 'off', l: 'The trip is off for now', h: 'Keep your payment as credit',
        m: 'Keep the ' + money(paidSum()) + ' you paid as Zo credit, valid for 12 months at Zo Hotel Goa or Mumbai, for any dates you like.',
        b: 'Keep My Credit', go: function () {
          var before = snapshot(); B.prev = before; B.status = 'credit'; save(); render(); closeSheet('cancelSheet'); goTo('booking'); flashCard();
          toast(money(paidSum()) + ' kept as Zo credit for 12 months.', function () { B = before; save(); render(); });
        } },
      { k: 'other', l: 'Something else', h: 'Talk to the front desk first',
        m: 'Talk to the front desk on +91 832 400 0200, any hour. Most things can be sorted before anything changes.',
        b: 'Talk to the Front Desk', go: function () { window.location.href = 'tel:+918324000200'; } }
    ];
  }
  var cxPick = null;
  function drawWhy () {
    var R = reasons();
    $('cxWhy').innerHTML = R.map(function (r) { return '<button type="button" class="why__o" role="radio" aria-checked="' + (r.k === cxPick) + '" data-k="' + r.k + '">' + r.l + '</button>'; }).join('');
    var r = R.filter(function (x) { return x.k === cxPick; })[0];
    $('cxH').textContent = r ? r.h : 'Choose a reason above';
    $('cxMsg').textContent = r ? r.m : 'We’ll show you what we can do about it.';
    var p = $('cxPrimary'); p.hidden = !r; if (r) p.textContent = r.b;
  }
  $('cancelOpen').addEventListener('click', function () {
    cxPick = null; $('cxAsk').hidden = false; $('cxConfirm').hidden = true; drawWhy(); openSheet('cancelSheet');
  });
  $('cxWhy').addEventListener('click', function (e) { var b = e.target.closest('.why__o'); if (b) { cxPick = b.dataset.k; drawWhy(); } });
  $('cxPrimary').addEventListener('click', function () { var r = reasons().filter(function (x) { return x.k === cxPick; })[0]; if (r) r.go(); });
  $('cxGo').addEventListener('click', function () {
    var c = calc();
    $('cxConfMsg').textContent = 'Booking ' + B.ref + ' for ' + apRange(c.a, c.o) + ' will be canceled, and the ' + money(paidSum()) + ' you paid goes back to card ending 4242. Demo payment, so no real money moves.';
    $('cxAsk').hidden = true; $('cxConfirm').hidden = false; $('cxDo').focus();
  });
  $('cxDo').addEventListener('click', function () {
    var before = snapshot(); B.prev = before; B.ledger.push({ on: iso(new Date()), amt: -paidSum() }); B.status = 'canceled'; save(); render(); closeSheet('cancelSheet'); goTo('booking');
    toast('Booking ' + B.ref + ' canceled. ' + money(before.ledger.reduce(function (s, l) { return s + l.amt; }, 0)) + ' goes back to card ending 4242.', function () { B = before; save(); render(); });
  });
  $('restoreBtn').addEventListener('click', function () {
    if (B.prev) { B = B.prev; B.prev = null; } else B.status = 'confirmed';
    save(); render(); flashCard(); toast('Your booking is confirmed again, exactly as it was.');
  });

  /* 7. arrival details ----------------------------------------------------------- */
  var LABEL = { flight: ['Flight number', 'For example, 6E 512'], train: ['Train number', 'For example, 10103'], bus: ['Bus operator and number', 'For example, Kadamba 214'] };
  function modeVal () { return (document.querySelector('input[name="mode"]:checked') || {}).value || 'flight'; }
  function setMode () { var l = LABEL[modeVal()]; $('arrNumLab').textContent = l[0]; $('arrNum').placeholder = l[1]; }
  document.querySelectorAll('input[name="mode"]').forEach(function (r) { r.addEventListener('change', setMode); });
  function renderArrival () {
    var c = calc();
    $('arrDay').textContent = apDate(c.a, false);
    $('arrLede').textContent = c.n >= 3
      ? 'Your ' + word(c.n) + '-night stay includes pickup from the airport, railway station or bus stand.'
      : 'Pickup is included on stays of three nights or more. Add your arrival anyway and the front desk can book a car for you.';
    if (B.arrival) {
      var m = document.querySelector('input[name="mode"][value="' + B.arrival.mode + '"]'); if (m) m.checked = true;
      setMode(); $('arrNum').value = B.arrival.num; $('arrTime').value = B.arrival.time;
      $('arrOk').textContent = arrivalLine();
    }
  }
  function arrivalLine () {
    var a = B.arrival, c = calc(), t = a.time.split(':'), h = +t[0], ap = h >= 12 ? 'p.m.' : 'a.m.';
    var when = (h % 12 || 12) + (t[1] !== '00' ? ':' + t[1] : '') + ' ' + ap;
    var what = a.mode === 'flight' ? 'flight ' + a.num + ' at the airport' : a.mode === 'train' ? 'train ' + a.num + ' at the station' : a.num + ' at the bus stand';
    return (c.n >= 3 ? 'Saved. Your driver will meet ' : 'Saved. The front desk will arrange a car for ') + what + ' at ' + when + ' on ' + apDate(c.a, false) + '. We send the driver’s name and number a day before.';
  }
  $('arrForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var num = $('arrNum').value.trim(), time = $('arrTime').value, err = $('arrErr');
    err.textContent = ''; $('arrOk').textContent = '';
    if (!num) { err.textContent = 'Add your ' + LABEL[modeVal()][0].toLowerCase() + ' so the driver can track it.'; $('arrNum').focus(); return; }
    if (!time) { err.textContent = 'Add the time you arrive so the driver is there on time.'; $('arrTime').focus(); return; }
    B.arrival = { mode: modeVal(), num: num, time: time }; save();
    $('arrOk').textContent = arrivalLine();
  });

  /* hero video ----------------------------------------------------------------- */
  (function () {
    var v = $('heroVideo'), btn = $('heroPause'), paused = false;
    if (!v) return;
    v.addEventListener('playing', function () { v.classList.add('is-playing'); });
    function run () {
      if (paused || document.hidden || reduce.matches) { v.pause(); return; }
      var p = v.play(); if (p && p.catch) p.catch(function () {});
    }
    btn.addEventListener('click', function () {
      paused = !paused; btn.setAttribute('aria-pressed', String(paused));
      $('heroPauseT').textContent = paused ? 'Play video' : 'Pause video'; run();
    });
    document.addEventListener('visibilitychange', run);
    run();
  }());

  /* toast ------------------------------------------------------------------------- */
  var tTimer = null, tUndo = null;
  function toast (msg, undo) {
    $('toastMsg').textContent = msg; tUndo = undo || null; $('toastUndo').hidden = !undo; $('toast').hidden = false;
    clearTimeout(tTimer); tTimer = setTimeout(hideToast, undo ? 9000 : 5000);
  }
  function hideToast () { $('toast').hidden = true; tUndo = null; }
  $('toastUndo').addEventListener('click', function () { var f = tUndo; hideToast(); if (f) { f(); flashCard(); } });
  $('toastClose').addEventListener('click', hideToast);

  $('resetDemo').addEventListener('click', function () { try { localStorage.removeItem(KEY); } catch (e) {} location.reload(); });

  tourShow(0);
  render();
}());
