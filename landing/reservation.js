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
    resort: { name: 'Sea View Room',      rate: 13500, cap: 3, no: 'Room 214', size: '44 m²', beds: 'King bed and a child’s bed',
              img: '../zo-assets/room-resort.jpg', perks: ['Private sunset terrace'] },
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
  // Each room type has its own calendar: other guests hold some nights, so a
  // different room is offered only when it is free for every night of the stay.
  var HELD = {
    garden: function (d) { return d.getDay() === 6 && d.getDate() % 2 === 0; },
    resort: function () { return false; },
    suite:  function (d) { var m = d.getMonth(), dt = d.getDate(); return d.getDay() === 5 || d.getDay() === 6 || (m === 1 && dt >= 16 && dt <= 17); }
  };
  function roomFull (k, d) { return nightFull(d) || HELD[k](d); }
  function firstTaken (k, a, o) {
    for (var x = new Date(a); x < o; x = addDays(x, 1)) if (roomFull(k, x)) return x;
    return null;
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
    $('stripIn').innerHTML = dayDate(c.a, false) + '<small>from 11 a.m.</small>';
    $('stripOut').innerHTML = dayDate(c.o, false) + '<small>until 1 p.m.</small>';
    $('stripRoom').textContent = r.name;
    var gt = guestsText(B.adults, B.children) + (B.pet ? ', one pet' : '');
    $('stripGuests').textContent = gt;
    $('factIn').textContent = dayDate(c.a);
    $('factOut').textContent = dayDate(c.o);
    $('factRoom').textContent = r.name;
    $('factRoomNo').textContent = r.no + ' · ' + r.size;
    $('factGuests').textContent = gt;
    $('factBeds').textContent = r.beds;

    var incl = ['Breakfast for every guest'];
    if (c.n >= 3) incl.push('Pickup from the airport, station or bus stand');
    incl = incl.concat(B.children ? ['Daycare for kids with trained staff'] : [], r.perks, ['Lagoon pool and beach cinema evenings'], B.pet ? ['A bed, bowls and treats for your pet'] : []);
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
      : 'Your booking is now for a ' + r.name + '. The tour shows the Sea View Room; open See Available Rooms to compare.';

    var pb = $('petBtn');
    pb.textContent = B.pet ? 'Remove My Pet' : 'Add My Pet';
    pb.setAttribute('aria-pressed', String(!!B.pet)); pb.hidden = off;
    $('petState').textContent = B.pet ? 'Your pet is on booking ' + B.ref + '. A bed, bowls and treats will be in your room.' : '';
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
    { t: 'Sunset terrace', img: 'tour-terrace.jpg', d: 'Once the kids are asleep, room service brings dinner out here as the sun sets.',
      alt: 'A private terrace at sunset: a teak table with drinks, two loungers, palms and the sea',
      spots: [{ x: 40, y: 40, h: 'West-facing view', p: 'The sun sets straight ahead over the Arabian Sea.' },
              { x: 52, y: 80, h: 'Dinner for two', p: 'Room service until midnight, set out on the terrace.', low: false },
              { x: 88, y: 66, h: 'Two loungers', p: 'Cushioned and shaded by the roof in the afternoon.', side: 'r' }] },
    { t: 'Child’s corner', img: 'tour-kids.jpg', d: 'Your child sleeps in a corner of their own, so the evening stays yours.',
      alt: 'A sofa made up as a child’s bed with a soft toy, a kids’ bathrobe, a lamp and picture books by the window',
      spots: [{ x: 50, y: 78, h: 'Child’s bed', p: 'Fresh linen, a soft toy and a kids’ bathrobe.' },
              { x: 73, y: 60, h: 'Picture books', p: 'A small shelf of books for bedtime, in English and Konkani.', side: 'r' },
              { x: 10, y: 38, h: 'Reading lamp', p: 'Soft light for one last story, then lights out.', side: 'l' }] }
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
    for (var x = new Date(a); x < o; x = addDays(x, 1)) { var mine = x >= day(B.inDate) && x < day(B.outDate); if (!mine && roomFull(B.room, x)) { note.textContent = 'Your ' + ROOMS[B.room].name + ' is taken on ' + apDate(x) + '. Try nearby dates.'; return; } }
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
    var g = gA + gC, c0 = calc(), n = c0.n, curTotal = c0.total;
    function free (k) { return k === B.room || !firstTaken(k, c0.a, c0.o); }
    if (ROOMS[pick].cap < g || !free(pick)) pick = Object.keys(ROOMS).filter(function (k) { return ROOMS[k].cap >= g && free(k); })[0] || pick;
    $('rsAvail').textContent = 'Other rooms depend on what is free for ' + apRange(c0.a, c0.o) + '. Rooms taken on any of your nights are marked.';
    $('roomOpts').innerHTML = Object.keys(ROOMS).map(function (k) {
      var r = ROOMS[k], tk = k === B.room ? null : firstTaken(k, c0.a, c0.o), fits = r.cap >= g, ok = fits && !tk, t = r.rate * n + feeFor(k), d = t - curTotal;
      return '<button type="button" class="ropt' + (tk ? ' is-taken' : '') + '" role="radio" data-k="' + k + '" aria-checked="' + (k === pick) + '"' + (ok ? '' : ' aria-disabled="true"') + '>' +
        '<img src="' + r.img + '" alt="" loading="lazy">' +
        '<div><b>' + r.name + (k === B.room ? '<span class="ropt__tag">Current room</span>' : '') + '</b><small>' + r.size + ' · sleeps ' + word(r.cap) + ' · ' + money(r.rate) + ' a night</small>' +
        (tk ? '<small class="ropt__no">Not available: taken on ' + apDate(tk, false) + '</small>'
          : !fits ? '<small>Too small: sleeps ' + word(r.cap) + ', and your booking has ' + word(g) + ' guests.</small>'
          : k !== B.room ? '<small class="ropt__yes">Available for all ' + word(n) + ' nights</small>' : '') + '</div>' +
        '<strong>' + money(t) + '<span>' + (k === B.room ? 'your total' : d > 0 ? '+' + money(d) + ' for ' + word(n) + ' nights' : '−' + money(-d) + ' for ' + word(n) + ' nights') + '</span></strong></button>';
    }).join('');
    var changed = pick !== B.room || gA !== B.adults || gC !== B.children, fitsPick = ROOMS[pick].cap >= g && free(pick);
    $('rsConfirm').disabled = !changed || !fitsPick;
    $('rsNote').textContent = !fitsPick ? 'No available room sleeps ' + word(g) + ' guests on these dates. Call the front desk and we will look at two rooms side by side or nearby dates.'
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
    var smaller = Object.keys(ROOMS).filter(function (k) { return ROOMS[k].cap >= g - 1 && ROOMS[k].rate < c.r.rate && !firstTaken(k, c.a, c.o); })
      .sort(function (x, y) { return ROOMS[y].rate - ROOMS[x].rate; })[0];
    return [
      { k: 'price', l: 'We found a lower price elsewhere', h: 'Compare what’s included',
        m: 'Your ' + money(c.total) + ' covers ' + word(c.n) + ' nights in a ' + c.r.name + ', breakfast for every guest' + (c.n >= 3 ? ', pickup on arrival' : '') + (B.children ? ' and daycare for the kids' : '') + '. Compare what’s included in the other price before you decide.',
        b: 'Compare What’s Included', go: function () { closeSheet('cancelSheet'); goTo('booking'); flashCard(); } },
      { k: 'rest', l: 'We’re not sure we’ll get any rest', h: 'See your free hours',
        m: 'Breakfast, pickup' + (B.children ? ', daycare' : '') + ' and the beach cinema are already on your booking. See your free hours on a typical day at Zo before you decide.',
        b: 'See My Free Hours', go: function () { closeSheet('cancelSheet'); goTo('day'); dayShow(0, true); } },
      { k: 'room', l: 'We’re not sure the room will suit us', h: 'See your room first',
        m: 'See the bedroom, bathroom, terrace and child’s corner of the room you booked. If it isn’t right, see which other rooms are available for your dates.',
        b: 'See My Room', go: function () { closeSheet('cancelSheet'); goTo('room'); } },
      { k: 'dates', l: 'Our dates have moved', h: 'Change your dates instead',
        m: 'Change your dates up to 72 hours before check-in and pay the rate for the new nights. Moving into peak dates, such as Diwali or Christmas and New Year, adds 20% to those nights.',
        b: 'Change My Dates', go: function () { closeSheet('cancelSheet'); openDates(); } },
      g > 1 && smaller
        ? { k: 'fewer', l: 'Fewer of us are coming', h: 'Change your room instead',
            m: 'Change your room to a ' + ROOMS[smaller].name + ', available for your dates. It fits ' + word(g - 1) + ' guests and costs ' + money((c.r.rate - ROOMS[smaller].rate) * c.n) + ' less for your ' + word(c.n) + ' nights.',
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

  /* your day ------------------------------------------------------------------ */
  var DAY = [
    { at: '8 a.m.', t: 'Breakfast by the sea', img: 'amen-breakfast.jpg', h: 1,
      alt: 'Breakfast laid out on a teak table by the beach',
      we: 'Breakfast for every guest, made fresh and brought to the table. No packing snacks, no clearing up.',
      you: 'A second coffee and the sea, while the kids finish their pancakes.' },
    { at: '10 a.m.', t: 'Daycare opens', img: 'feat-kids.jpg', h: 3,
      alt: 'A staff member plays a picture-block game with young children',
      we: 'Trained staff run games, crafts and a nap until 1 p.m. You get a message if anything comes up.',
      you: 'Three hours for the spa, a swim or simply a nap of your own.' },
    { at: '2 p.m.', t: 'The lagoon pool', img: 'dest-goa.jpg', h: 1,
      alt: 'A child paddles in the shallow end while a parent reads on a lounger',
      we: 'A lifeguard watches the shallow end, and towels and drinks come to your lounger.',
      you: 'An hour with a book, a few steps from the water.' },
    { at: '7 p.m.', t: 'Beach cinema', img: 'amen-cinema.jpg', h: 1,
      alt: 'An open-air cinema screen on the sand at dusk',
      we: 'A family film on the sand, with blankets and popcorn. It finishes by 8:30, ready for bed.',
      you: 'Watch together, or sit at the back with a drink and watch the sunset.' },
    { at: '9 p.m.', t: 'Dinner on your terrace', img: 'tour-terrace.jpg', h: 2,
      alt: 'A private terrace at sunset with a teak table, drinks and the sea',
      we: 'Room service sets dinner on your terrace while your child sleeps in their own corner.',
      you: 'Dinner for two by the sea. The evening is yours.' }
  ];
  var dayI = 0, dayAuto = null;
  function dayShow (i, stop) {
    if (stop) { clearInterval(dayAuto); dayAuto = null; }
    dayI = (i + DAY.length) % DAY.length;
    var d = DAY[dayI], img = $('dayImg'), sum = 0, all = 0;
    DAY.forEach(function (x, k) { all += x.h; if (k <= dayI) sum += x.h; });
    $('dayRail').innerHTML = DAY.map(function (x, k) {
      return '<button type="button" role="tab" class="day__stop' + (k < dayI ? ' is-past' : '') + '" aria-selected="' + (k === dayI) + '" tabindex="' + (k === dayI ? 0 : -1) + '" data-i="' + k + '"><b>' + x.at + '</b><span>' + x.t + '</span></button>';
    }).join('');
    img.classList.add('is-fading');
    setTimeout(function () { img.src = '../zo-assets/' + d.img; img.alt = d.alt; img.onload = function () { img.classList.remove('is-fading'); }; if (img.complete) img.classList.remove('is-fading'); }, reduce.matches ? 0 : 200);
    $('dayTime').textContent = d.at; $('dayT').textContent = d.t; $('dayWe').textContent = d.we; $('dayYou').textContent = d.you;
    $('dayTally').textContent = cap(word(sum)) + (sum === 1 ? ' hour' : ' hours');
    $('dayBar').style.width = (sum / all * 100) + '%';
    $('dayStage').setAttribute('aria-label', d.at + ', ' + d.t);
  }
  $('dayRail').addEventListener('click', function (e) { var b = e.target.closest('[data-i]'); if (b) dayShow(+b.dataset.i, true); });
  $('dayRail').addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); dayShow(dayI + 1, true); $('dayRail').querySelector('[aria-selected="true"]').focus(); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); dayShow(dayI - 1, true); $('dayRail').querySelector('[aria-selected="true"]').focus(); }
  });
  $('dayPrev').addEventListener('click', function () { dayShow(dayI - 1, true); });
  $('dayNext').addEventListener('click', function () { dayShow(dayI + 1, true); });
  dayShow(0);
  // Walk through the day on its own once it scrolls into view, until the guest takes over.
  if (!reduce.matches && 'IntersectionObserver' in window) {
    var dio = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting) return; dio.disconnect();
      dayAuto = setInterval(function () { if (dayI === DAY.length - 1) { clearInterval(dayAuto); dayAuto = null; return; } dayShow(dayI + 1); }, 4200);
    }, { threshold: .5 });
    dio.observe($('dayStage'));
  }

  /* pets ------------------------------------------------------------------------- */
  $('petBtn').addEventListener('click', function () {
    var before = snapshot(); B.pet = !B.pet; save(); render();
    toast(B.pet ? 'Your pet is added to booking ' + B.ref + ', at no extra charge.' : 'Your pet is removed from booking ' + B.ref + '.', function () { B = before; save(); render(); });
  });

  /* motion: reveal on scroll, active nav link, rating count-up --------------------- */
  (function () {
    if (!('IntersectionObserver' in window)) return;
    var els = document.querySelectorAll('.head, .res, .day, .amen__c, .pets__img, .pets__b, .rate, .rev, .arr > *, .tour');
    els.forEach(function (e) { e.classList.add('rv'); });
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    els.forEach(function (e) { io.observe(e); });

    var big = document.querySelector('.rate__big');
    var rio = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting) return; rio.disconnect();
      document.querySelector('.rate').classList.add('is-on');
      if (reduce.matches) return;
      var t0 = null;
      (function f (t) { t0 = t0 || t; var k = Math.min(1, (t - t0) / 1100); big.textContent = (4.8 * (1 - Math.pow(1 - k, 3))).toFixed(1); if (k < 1) requestAnimationFrame(f); }(performance.now()));
    }, { threshold: .4 });
    rio.observe(document.querySelector('.rate'));

    var links = document.querySelectorAll('.nav__r a:not(.cta)');
    var nio = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        if (!en.isIntersecting) return;
        links.forEach(function (l) { l.classList.toggle('is-on', l.getAttribute('href') === '#' + en.target.id); });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    ['booking', 'room', 'day', 'included', 'pets', 'reviews', 'arrival'].forEach(function (id) { nio.observe($(id)); });

    var nav = document.querySelector('.nav'), stage = document.querySelector('.hero__stage');
    window.addEventListener('scroll', function () {
      var y = window.scrollY; nav.classList.toggle('is-scrolled', y > 10);
      if (!reduce.matches && y < 900) stage.style.transform = 'translateY(' + (y * 0.25) + 'px) scale(1.04)';
    }, { passive: true });
  }());
  // Headline words rise in one after another.
  (function () {
    var h = $('heroH'); if (reduce.matches) return;
    h.innerHTML = h.textContent.split(' ').map(function (w, i) { return '<span class="w" style="animation-delay:' + (0.12 + i * 0.09) + 's">' + w + '</span>'; }).join(' ');
  }());

  $('resetDemo').addEventListener('click', function () { try { localStorage.removeItem(KEY); } catch (e) {} location.reload(); });

  tourShow(0);
  render();
}());
