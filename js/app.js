(function () {
    'use strict';

    var $ = function (sel, root) { return (root || document).querySelector(sel); };
    var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

    /* ============================================================
     * Helpers
     * ========================================================== */

    function pad(n) { return (n < 10 ? '0' : '') + n; }

    function toISO(d) {
        return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    }

    function addDays(days, from) {
        var d = from ? new Date(from.getTime()) : new Date();
        d.setDate(d.getDate() + days);
        return d;
    }

    function parseISO(str) {
        var p = str.split('-');
        return new Date(+p[0], +p[1] - 1, +p[2]);
    }

    function formatDate(str) {
        return parseISO(str).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    }

    function daysBetween(a, b) {
        return Math.round((parseISO(b) - parseISO(a)) / 86400000);
    }

    function formatDuration(min) {
        return Math.floor(min / 60) + 'h ' + pad(min % 60) + 'm';
    }

    function addMinutes(time, min) {
        var p = time.split(':');
        var total = (+p[0] * 60 + +p[1] + min) % (24 * 60);
        return pad(Math.floor(total / 60)) + ':' + pad(total % 60);
    }

    // "Lisbon (LIS)" -> { city: "Lisbon", code: "LIS" }
    function parsePlace(value) {
        var m = value.match(/^(.*?)\s*\(([A-Za-z]{3})\)\s*$/);
        if (m) return { city: m[1], code: m[2].toUpperCase() };
        var city = value.trim();
        return { city: city, code: city.slice(0, 3).toUpperCase() };
    }

    function euro(n) { return '€' + Math.round(n).toLocaleString('en-GB'); }

    function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

    function slug(text) { return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''); }

    function escapeHTML(str) {
        return String(str).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    var today = toISO(new Date());

    /* ============================================================
     * Storage (keeps saved items, bookings and form values)
     * ========================================================== */

    var store = {
        get: function (key, fallback) {
            try {
                var v = localStorage.getItem('trillo:' + key);
                return v === null ? fallback : JSON.parse(v);
            } catch (e) { return fallback; }
        },
        set: function (key, value) {
            try { localStorage.setItem('trillo:' + key, JSON.stringify(value)); } catch (e) { /* private mode */ }
        }
    };

    /* ============================================================
     * Toast
     * ========================================================== */

    var toastEl = $('.toast');
    var toastTimer;

    function toast(message) {
        toastEl.textContent = message;
        toastEl.classList.add('toast--visible');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () {
            toastEl.classList.remove('toast--visible');
        }, 4000);
    }

    /* ============================================================
     * Router
     * ========================================================== */

    var ROUTES = {
        hotel: { title: 'Hotel Las Palmas', search: 'Search hotels' },
        flight: { title: 'Flights', search: 'Search destinations' },
        car: { title: 'Car rental', search: 'Search pick-up locations' },
        tours: { title: 'Tours & experiences', search: 'Search tours by destination' }
    };

    var currentRoute = null;
    var headerInput = $('#header-search');

    function route() {
        var name = location.hash.replace('#', '') || 'hotel';
        if (!ROUTES[name]) {
            if (currentRoute) return;      // unknown hash: stay where we are
            name = 'hotel';
        }
        var isFirst = currentRoute === null;
        currentRoute = name;

        $$('.view').forEach(function (view) {
            view.hidden = view.getAttribute('data-view') !== name;
        });

        $$('.side-nav__link').forEach(function (link) {
            var active = link.getAttribute('data-route') === name;
            link.parentElement.classList.toggle('side-nav__item--active', active);
            if (active) link.setAttribute('aria-current', 'page');
            else link.removeAttribute('aria-current');
        });

        headerInput.placeholder = ROUTES[name].search;
        $('[data-header-search-label]').textContent = ROUTES[name].search;
        document.title = 'trillo — ' + ROUTES[name].title;
        closePopovers();

        // Move focus to the new view for keyboard and screen reader users
        if (!isFirst) {
            var heading = $('[data-view="' + name + '"] [tabindex="-1"]');
            if (heading) heading.focus({ preventScroll: true });
            $('.container').scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }

    window.addEventListener('hashchange', route);

    // Skip link: jump to the main content without changing the route
    $('[data-skip]').addEventListener('click', function (e) {
        e.preventDefault();
        var heading = $('[data-view="' + currentRoute + '"] [tabindex="-1"]');
        (heading || $('#main')).focus();
    });

    /* ============================================================
     * Header popovers (saved, messages, account)
     * ========================================================== */

    var triggers = $$('[data-popover-trigger]');

    function panelFor(trigger) { return document.getElementById(trigger.getAttribute('aria-controls')); }

    function closePopovers(except) {
        triggers.forEach(function (t) {
            if (t === except) return;
            t.setAttribute('aria-expanded', 'false');
            panelFor(t).hidden = true;
        });
    }

    triggers.forEach(function (trigger) {
        trigger.addEventListener('click', function () {
            var open = trigger.getAttribute('aria-expanded') !== 'true';
            closePopovers(trigger);
            trigger.setAttribute('aria-expanded', String(open));
            panelFor(trigger).hidden = !open;
            if (open && trigger.getAttribute('aria-controls') === 'panel-messages') markMessagesRead();
        });
    });

    document.addEventListener('click', function (e) {
        if (!e.target.closest('.user-nav__item')) closePopovers();
    });

    document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape') return;
        var open = triggers.filter(function (t) { return t.getAttribute('aria-expanded') === 'true'; })[0];
        if (open) {
            closePopovers();
            open.focus();
        }
    });

    // ---- Messages ----
    function markMessagesRead() {
        store.set('messagesRead', true);
        $('[data-message-count]').hidden = true;
    }
    if (store.get('messagesRead', false)) $('[data-message-count]').hidden = true;

    // ---- Saved items ----
    var saved = store.get('saved', []);

    function isSaved(id) { return saved.some(function (s) { return s.id === id; }); }

    function renderSaved() {
        var badge = $('[data-saved-count]');
        badge.textContent = saved.length;
        badge.hidden = saved.length === 0;
        $('[data-saved-empty]').hidden = saved.length > 0;
        $('[data-saved-list]').innerHTML = saved.map(function (s) {
            return '<li class="saved-item">' +
                '<div class="saved-item__body">' +
                    '<button type="button" class="saved-item__title" data-goto="' + escapeHTML(s.route) + '">' + escapeHTML(s.title) + '</button>' +
                    '<p class="saved-item__meta">' + escapeHTML(s.meta) + '</p>' +
                '</div>' +
                '<button type="button" class="btn-plain" data-unsave="' + escapeHTML(s.id) + '" aria-label="Remove ' + escapeHTML(s.title) + '">Remove</button>' +
            '</li>';
        }).join('');

        $$('[data-save]').forEach(function (btn) {
            btn.setAttribute('aria-pressed', String(isSaved(btn.getAttribute('data-save'))));
        });
    }

    function toggleSaved(item) {
        if (isSaved(item.id)) {
            saved = saved.filter(function (s) { return s.id !== item.id; });
            toast('Removed from saved items.');
        } else {
            saved.push(item);
            toast('Saved! Find it under the bookmark icon at the top.');
        }
        store.set('saved', saved);
        renderSaved();
    }

    $('[data-saved-list]').addEventListener('click', function (e) {
        var remove = e.target.closest('[data-unsave]');
        var go = e.target.closest('[data-goto]');
        if (remove) {
            var id = remove.getAttribute('data-unsave');
            saved = saved.filter(function (s) { return s.id !== id; });
            store.set('saved', saved);
            renderSaved();
            triggers[0].focus();
        } else if (go) {
            closePopovers();
            location.hash = '#' + go.getAttribute('data-goto');
        }
    });

    // ---- Bookings (account menu) ----
    var bookings = store.get('bookings', []);

    function renderBookings() {
        $('[data-booking-empty]').hidden = bookings.length > 0;
        $('[data-booking-list]').innerHTML = bookings.map(function (b, i) {
            return '<li class="saved-item">' +
                '<div class="saved-item__body">' +
                    '<p class="saved-item__name">' + escapeHTML(b.title) + '</p>' +
                    '<p class="saved-item__meta">' + escapeHTML(b.meta) + '</p>' +
                '</div>' +
                '<button type="button" class="btn-plain" data-cancel-booking="' + i + '" aria-label="Cancel booking: ' + escapeHTML(b.title) + '">Cancel</button>' +
            '</li>';
        }).join('');
    }

    $('[data-booking-list]').addEventListener('click', function (e) {
        var btn = e.target.closest('[data-cancel-booking]');
        if (!btn) return;
        bookings.splice(+btn.getAttribute('data-cancel-booking'), 1);
        store.set('bookings', bookings);
        renderBookings();
        toast('Booking cancelled. No charge was made.');
        triggers[2].focus();
    });

    // ---- Theme ----
    var themeToggle = $('[data-theme-toggle]');

    function setTheme(theme, persist) {
        document.documentElement.setAttribute('data-theme', theme);
        themeToggle.setAttribute('aria-checked', String(theme === 'dark'));
        if (persist) {
            try { localStorage.setItem('trillo:theme', theme); } catch (e) { /* ignore */ }
        }
    }

    setTheme(document.documentElement.getAttribute('data-theme') || 'light', false);
    themeToggle.addEventListener('click', function () {
        setTheme(themeToggle.getAttribute('aria-checked') === 'true' ? 'light' : 'dark', true);
    });

    $('[data-sign-out]').addEventListener('click', function () {
        closePopovers();
        toast('This is a demo, so accounts aren’t connected yet.');
    });

    /* ============================================================
     * Form helpers: validation, loading state, persistence
     * ========================================================== */

    function setError(input, message) {
        var field = input.closest('.field');
        var error = $('#' + input.id + '-error');
        field.classList.toggle('field--invalid', !!message);
        if (message) {
            input.setAttribute('aria-invalid', 'true');
            input.setAttribute('aria-describedby', error.id);
        } else {
            input.removeAttribute('aria-invalid');
            input.removeAttribute('aria-describedby');
        }
        if (error) {
            error.innerHTML = message
                ? '<svg class="field__error-icon" aria-hidden="true"><use href="img/icons.svg#icon-alert"></use></svg>' + message
                : '';
        }
    }

    // rules: array of [input, fn returning an error message or '']
    function validate(rules) {
        var firstInvalid = null;
        rules.forEach(function (rule) {
            var msg = rule[1]();
            setError(rule[0], msg);
            if (msg && !firstInvalid) firstInvalid = rule[0];
        });
        if (firstInvalid) firstInvalid.focus();
        return !firstInvalid;
    }

    function required(input, label) {
        return function () { return input.value.trim() ? '' : label + ' is required.'; };
    }

    // Clear an error as soon as the user edits the field
    $$('.field__input').forEach(function (input) {
        ['input', 'change'].forEach(function (type) {
            input.addEventListener(type, function () {
                if (input.closest('.field').classList.contains('field--invalid')) setError(input, '');
            });
        });
    });

    // Show a spinner on the submit button and skeletons in the list,
    // then run `done` (results feel like a real search).
    function withLoading(form, list, skeleton, busyText, done) {
        var btn = $('[type="submit"]', form);
        if (btn.getAttribute('aria-busy') === 'true') return;
        var label = btn.textContent;
        btn.setAttribute('aria-busy', 'true');
        btn.textContent = busyText;
        if (list) {
            list.setAttribute('aria-busy', 'true');
            list.insertAdjacentHTML('afterbegin', skeleton);
        }
        setTimeout(function () {
            if (list) {
                $$('.skeleton-card', list).forEach(function (s) { s.remove(); });
                list.removeAttribute('aria-busy');
            }
            btn.removeAttribute('aria-busy');
            btn.textContent = label;
            done();
        }, 750);
    }

    function repeat(html, n) { return new Array(n + 1).join(html); }

    var SKELETON_ROW = repeat(
        '<li class="skeleton-card" aria-hidden="true">' +
            '<span class="skeleton skeleton--circle"></span>' +
            '<span class="skeleton skeleton--w30"></span>' +
            '<span class="skeleton skeleton--grow"></span>' +
            '<span class="skeleton skeleton--w30"></span>' +
        '</li>', 3);

    var SKELETON_CARD = repeat(
        '<li class="skeleton-card skeleton-card--tall" aria-hidden="true">' +
            '<span class="skeleton skeleton--media"></span>' +
            '<span class="skeleton skeleton--w70"></span>' +
            '<span class="skeleton skeleton--w50"></span>' +
            '<span class="skeleton skeleton--w30"></span>' +
        '</li>', 3);

    // Remember what the user typed between visits
    function persistForm(form, key) {
        var data = store.get('form:' + key, null);
        if (data) {
            Array.prototype.forEach.call(form.elements, function (el) {
                if (!el.name || !(el.name in data)) return;
                var v = data[el.name];
                if (el.type === 'radio') {
                    el.checked = el.value === v;
                } else if (el.type === 'date') {
                    if (v && v >= today) el.value = v;     // never restore a past date
                } else if (el.tagName === 'SELECT') {
                    var exists = Array.prototype.some.call(el.options, function (o) { return o.value === v; });
                    if (exists) el.value = v;
                } else {
                    el.value = v;
                }
            });
        }
        function save() {
            var out = {};
            Array.prototype.forEach.call(form.elements, function (el) {
                if (!el.name) return;
                if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; }
                else out[el.name] = el.value;
            });
            store.set('form:' + key, out);
        }
        form.addEventListener('input', save);
        form.addEventListener('change', save);
    }

    // Time selects (every 30 minutes)
    $$('select[data-times]').forEach(function (select) {
        var selected = select.getAttribute('data-times');
        for (var h = 6; h <= 22; h++) {
            ['00', '30'].forEach(function (m) {
                var t = pad(h) + ':' + m;
                select.appendChild(new Option(t, t, false, t === selected));
            });
        }
    });

    // No past dates anywhere
    $$('input[type="date"]').forEach(function (input) { input.min = today; });

    function setDates(pairs) {
        pairs.forEach(function (p) { $(p[0]).value = toISO(addDays(p[1])); });
    }

    // Keep an end date after its start date
    function linkDates(startSel, endSel, minGap) {
        var start = $(startSel), end = $(endSel);
        function sync() {
            if (!start.value) return;
            var min = toISO(addDays(minGap, parseISO(start.value)));
            end.min = min;
            if (!end.value || end.value < min) end.value = min;
        }
        start.addEventListener('change', sync);
        return sync;
    }

    // Single-choice chip groups
    function chipGroup(attr, onChange) {
        $$('[' + attr + ']').forEach(function (chip) {
            chip.addEventListener('click', function () {
                $$('[' + attr + ']').forEach(function (c) {
                    c.setAttribute('aria-pressed', String(c === chip));
                });
                onChange(chip.getAttribute(attr));
            });
        });
    }

    /* ============================================================
     * Hotel view: gallery lightbox, reviews, booking dialog
     * ========================================================== */

    function initHotel() {
        // ---- Lightbox ----
        var lightbox = $('.lightbox');
        var photos = $$('.gallery__photo').map(function (img, i) {
            return { src: 'img/optimized/hotel-' + (i + 1) + '-1500.jpg', alt: img.alt };
        });
        var index = 0;

        function show(i) {
            index = (i + photos.length) % photos.length;
            var img = $('.lightbox__img', lightbox);
            img.src = photos[index].src;
            img.alt = photos[index].alt;
            $('[data-lightbox-caption]').textContent = photos[index].alt;
            $('[data-lightbox-counter]').textContent = (index + 1) + ' / ' + photos.length;
        }

        $$('[data-photo]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                show(+btn.getAttribute('data-photo'));
                lightbox.showModal();
            });
        });
        $('[data-lightbox-prev]').addEventListener('click', function () { show(index - 1); });
        $('[data-lightbox-next]').addEventListener('click', function () { show(index + 1); });
        lightbox.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowLeft') show(index - 1);
            if (e.key === 'ArrowRight') show(index + 1);
        });

        // ---- Reviews ----
        var toggle = $('[data-reviews-toggle]');
        var more = $('#reviews-more');
        toggle.addEventListener('click', function () {
            var expand = more.hidden;
            more.hidden = !expand;
            toggle.setAttribute('aria-expanded', String(expand));
            $('[data-reviews-label]').textContent = expand ? 'Show fewer reviews' : 'Show all 4 reviews';
        });

        // ---- Booking dialog ----
        var dialog = $('#booking-dialog');
        var form = $('[data-form="booking"]');
        var checkin = $('#booking-in'), checkout = $('#booking-out');

        setDates([['#booking-in', 14], ['#booking-out', 21]]);
        persistForm(form, 'booking');
        linkDates('#booking-in', '#booking-out', 1)();

        function updateSummary() {
            var room = $('input[name="room"]:checked', form);
            var nights = checkin.value && checkout.value ? daysBetween(checkin.value, checkout.value) : 0;
            if (nights < 1) {
                $('[data-booking-line]').textContent = 'Choose your check-in and check-out dates.';
                $('[data-booking-total]').textContent = '—';
                return null;
            }
            var price = +room.getAttribute('data-price');
            $('[data-booking-line]').textContent = room.value + ' · ' + plural(nights, 'night') + ' × ' + euro(price);
            $('[data-booking-total]').textContent = euro(nights * price);
            return { room: room.value, nights: nights, total: nights * price };
        }

        form.addEventListener('input', updateSummary);
        form.addEventListener('change', updateSummary);

        $('[data-open-booking]').addEventListener('click', function () {
            updateSummary();
            dialog.showModal();
        });

        form.addEventListener('submit', function (e) {
            e.preventDefault();
            var ok = validate([
                [checkin, required(checkin, 'Check-in date')],
                [checkout, function () {
                    if (!checkout.value) return 'Check-out date is required.';
                    if (checkout.value <= checkin.value) return 'Check-out must be after check-in.';
                    return '';
                }]
            ]);
            if (!ok) return;
            var summary = updateSummary();
            withLoading(form, null, '', 'Confirming…', function () {
                bookings.unshift({
                    title: 'Hotel Las Palmas · ' + summary.room,
                    meta: formatDate(checkin.value) + ' – ' + formatDate(checkout.value) + ' · ' + plural(summary.nights, 'night') + ' · ' + euro(summary.total)
                });
                store.set('bookings', bookings);
                renderBookings();
                dialog.close();
                toast('Booking confirmed! You can see it in your account menu (top right).');
            });
        });

        // Close buttons and backdrop clicks for every dialog
        $$('dialog').forEach(function (d) {
            $$('[data-close]', d).forEach(function (btn) {
                btn.addEventListener('click', function () { d.close(); });
            });
            d.addEventListener('click', function (e) {
                if (e.target === d) d.close();
            });
        });
    }

    /* ============================================================
     * Flights
     * ========================================================== */

    var AIRLINES = {
        SL: { name: 'SkyLuso', color: '#d12659' },
        AA: { name: 'Atlantic Air', color: '#2f6fd1' },
        BR: { name: 'Brisa Airways', color: '#1d7a43' },
        NJ: { name: 'NorthJet', color: '#c2610c' }
    };

    var FLIGHTS = [
        { airline: 'SL', no: 'SL 1351', dep: '07:15', duration: 165, stops: 0, price: 129 },
        { airline: 'AA', no: 'AA 220', dep: '09:40', duration: 310, stops: 1, via: 'MAD', price: 89 },
        { airline: 'BR', no: 'BR 418', dep: '12:05', duration: 170, stops: 0, price: 149 },
        { airline: 'NJ', no: 'NJ 77', dep: '14:30', duration: 395, stops: 1, via: 'BCN', price: 74 },
        { airline: 'SL', no: 'SL 1357', dep: '18:50', duration: 160, stops: 0, price: 118 },
        { airline: 'AA', no: 'AA 236', dep: '21:20', duration: 285, stops: 1, via: 'PAR', price: 96 }
    ];

    var CABIN_FACTOR = { 'Economy': 1, 'Premium economy': 1.6, 'Business': 3.2, 'First': 5 };

    var flightState = { from: null, to: null, sort: 'best', nonstop: false, pax: 2, cabin: 'Economy' };

    function bestScore(f) { return f.price + f.duration * 0.4 + f.stops * 40; }

    function renderFlights() {
        var list = FLIGHTS.filter(function (f) { return !flightState.nonstop || f.stops === 0; });
        var key = flightState.sort;
        list.sort(function (a, b) {
            if (key === 'price') return a.price - b.price;
            if (key === 'duration') return a.duration - b.duration;
            return bestScore(a) - bestScore(b);
        });

        var factor = CABIN_FACTOR[flightState.cabin] || 1;
        var cheapest = Math.min.apply(null, list.map(function (f) { return f.price; }));
        var fastest = Math.min.apply(null, list.map(function (f) { return f.duration; }));
        var from = escapeHTML(flightState.from.code), to = escapeHTML(flightState.to.code);

        $('[data-flight-list]').innerHTML = list.map(function (f) {
            var airline = AIRLINES[f.airline];
            var price = Math.round(f.price * factor);
            var tags = '';
            if (f.price === cheapest) tags += '<span class="tag tag--green">Cheapest</span>';
            if (f.duration === fastest) tags += '<span class="tag">Fastest</span>';
            return '' +
                '<li class="flight-card">' +
                    '<div class="flight-card__airline">' +
                        '<span class="airline-logo" style="background-color:' + airline.color + '" aria-hidden="true">' + f.airline + '</span>' +
                        '<div><p class="flight-card__airline-name">' + airline.name + '</p>' +
                        '<p class="flight-card__number">' + f.no + ' &middot; ' + escapeHTML(flightState.cabin) + '</p></div>' +
                    '</div>' +
                    '<div class="flight-card__route">' +
                        '<div class="flight-card__point"><p class="flight-card__time">' + f.dep + '</p><p class="flight-card__code">' + from + '</p></div>' +
                        '<div class="flight-card__path">' +
                            '<p class="flight-card__duration">' + formatDuration(f.duration) + '</p>' +
                            '<span class="flight-card__line" aria-hidden="true"><svg class="flight-card__plane"><use href="img/sprite.svg#icon-aircraft"></use></svg></span>' +
                            '<p class="flight-card__stops' + (f.stops ? '' : ' flight-card__stops--direct') + '">' + (f.stops ? '1 stop &middot; ' + f.via : 'Nonstop') + '</p>' +
                        '</div>' +
                        '<div class="flight-card__point"><p class="flight-card__time">' + addMinutes(f.dep, f.duration) + '</p><p class="flight-card__code">' + to + '</p></div>' +
                    '</div>' +
                    '<div class="flight-card__offer">' +
                        '<div class="flight-card__tags">' + tags + '</div>' +
                        '<p class="flight-card__price">' + euro(price) + '</p>' +
                        '<p class="flight-card__price-note">per person &middot; ' + euro(price * flightState.pax) + ' total</p>' +
                        '<button type="button" class="btn btn--tiny" data-select-flight="' + f.no + '" aria-label="Select ' + airline.name + ' flight ' + f.no + ', ' + euro(price) + ' per person">Select</button>' +
                    '</div>' +
                '</li>';
        }).join('');

        $('[data-flight-empty]').hidden = list.length > 0;
        $('[data-flight-count]').textContent = list.length
            ? plural(list.length, 'flight') + ' · ' + plural(flightState.pax, 'adult') + ' · prices include taxes and fees'
            : '';
        $('[data-flight-title]').textContent = flightState.from.city + ' → ' + flightState.to.city;
    }

    function initFlights() {
        var form = $('[data-form="flight"]');
        var from = $('#flight-from'), to = $('#flight-to');
        var depart = $('#flight-depart'), ret = $('#flight-return');

        to.value = 'Amsterdam (AMS)';
        setDates([['#flight-depart', 14], ['#flight-return', 21]]);
        persistForm(form, 'flight');
        linkDates('#flight-depart', '#flight-return', 0)();

        function syncTripType() {
            var oneWay = $('#trip-oneway').checked;
            ret.disabled = oneWay;
            ret.closest('.field').classList.toggle('field--disabled', oneWay);
            if (oneWay) setError(ret, '');
        }
        $$('input[name="trip"]').forEach(function (r) { r.addEventListener('change', syncTripType); });
        syncTripType();

        $('[data-swap]').addEventListener('click', function () {
            var tmp = from.value;
            from.value = to.value;
            to.value = tmp;
            this.classList.toggle('icon-btn--turned');
            form.dispatchEvent(new Event('input'));
        });

        function readForm() {
            flightState.from = parsePlace(from.value || 'Lisbon (LIS)');
            flightState.to = parsePlace(to.value || 'Amsterdam (AMS)');
            flightState.pax = +$('#flight-pax').value;
            flightState.cabin = $('#flight-cabin').value;
        }

        form.addEventListener('submit', function (e) {
            e.preventDefault();
            var ok = validate([
                [from, required(from, 'Departure city')],
                [to, function () {
                    if (!to.value.trim()) return 'Destination is required.';
                    if (parsePlace(to.value).code === parsePlace(from.value).code) return 'Destination must be different from departure.';
                    return '';
                }],
                [depart, required(depart, 'Departure date')],
                [ret, function () {
                    if (ret.disabled) return '';
                    if (!ret.value) return 'Return date is required.';
                    if (ret.value < depart.value) return 'Return must be after departure.';
                    return '';
                }]
            ]);
            if (!ok) return;

            readForm();
            var list = $('[data-flight-list]');
            list.innerHTML = '';
            withLoading(form, list, SKELETON_ROW, 'Searching…', function () {
                renderFlights();
                toast('Showing flights ' + flightState.from.city + ' → ' + flightState.to.city + ' on ' + formatDate(depart.value) + '.');
            });
            $('[data-flight-title]').scrollIntoView({ behavior: 'smooth', block: 'start' });
        });

        chipGroup('data-sort', function (value) {
            flightState.sort = value;
            renderFlights();
        });

        $('[data-nonstop]').addEventListener('change', function () {
            flightState.nonstop = this.checked;
            renderFlights();
        });

        $('[data-flight-list]').addEventListener('click', function (e) {
            var btn = e.target.closest('[data-select-flight]');
            if (btn) toast('Flight ' + btn.getAttribute('data-select-flight') + ' selected. Next step: passenger details.');
        });

        readForm();
        renderFlights();
    }

    /* ============================================================
     * Car rental
     * ========================================================== */

    var CARS = [
        { name: 'Fiat 500', type: 'economy', label: 'Economy', seats: 4, bags: 1, gear: 'Manual', price: 24,
          img: 'fiat-500', alt: 'Light blue Fiat 500 parked on a street' },
        { name: 'Volkswagen Polo', type: 'economy', label: 'Economy', seats: 5, bags: 2, gear: 'Manual', price: 29,
          img: 'vw-polo', alt: 'Silver Volkswagen Polo seen from the front' },
        { name: 'Toyota RAV4', type: 'suv', label: 'SUV', seats: 5, bags: 4, gear: 'Automatic', price: 52,
          img: 'toyota-rav4', alt: 'White Toyota RAV4 SUV' },
        { name: 'Peugeot 5008', type: 'suv', label: 'SUV', seats: 7, bags: 5, gear: 'Automatic', price: 61,
          img: 'peugeot-5008', alt: 'White Peugeot 5008 seven-seat SUV' },
        { name: 'BMW 3 Series', type: 'premium', label: 'Premium', seats: 5, bags: 3, gear: 'Automatic', price: 78,
          img: 'bmw-3-series', alt: 'White BMW 3 Series saloon' },
        { name: 'Tesla Model 3', type: 'electric', label: 'Electric', seats: 5, bags: 3, gear: 'Automatic', price: 69,
          img: 'tesla-model-3', alt: 'Red Tesla Model 3', electric: true }
    ];

    var carState = { filter: 'all', days: 7, location: 'Faro Airport (FAO)' };

    function renderCars() {
        var list = CARS.filter(function (c) { return carState.filter === 'all' || c.type === carState.filter; });
        $('[data-car-list]').innerHTML = list.map(function (c) {
            return '' +
                '<li class="car-card">' +
                    '<div class="car-card__media">' +
                        '<img class="car-card__photo" src="img/cars/' + c.img + '.jpg" alt="' + c.alt + '" width="640" height="427" loading="lazy">' +
                        '<span class="badge">' + c.label + '</span>' +
                    '</div>' +
                    '<div class="car-card__body">' +
                        '<h3 class="car-card__title">' + c.name + '</h3>' +
                        '<p class="car-card__similar">or similar</p>' +
                        '<ul class="spec-list">' +
                            '<li class="spec-list__item"><svg class="spec-list__icon" aria-hidden="true"><use href="img/icons.svg#icon-user"></use></svg>' + plural(c.seats, 'seat') + '</li>' +
                            '<li class="spec-list__item"><svg class="spec-list__icon" aria-hidden="true"><use href="img/icons.svg#icon-bag"></use></svg>' + plural(c.bags, 'bag') + '</li>' +
                            '<li class="spec-list__item"><svg class="spec-list__icon" aria-hidden="true"><use href="img/icons.svg#icon-gear"></use></svg>' + c.gear + '</li>' +
                            '<li class="spec-list__item"><svg class="spec-list__icon" aria-hidden="true"><use href="img/icons.svg#' + (c.electric ? 'icon-bolt' : 'icon-snow') + '"></use></svg>' + (c.electric ? 'Electric' : 'Air con') + '</li>' +
                        '</ul>' +
                        '<p class="car-card__perk"><svg class="car-card__perk-icon" aria-hidden="true"><use href="img/icons.svg#icon-check"></use></svg>Free cancellation</p>' +
                        '<div class="car-card__footer">' +
                            '<div><p class="car-card__price">' + euro(c.price) + '<span>/day</span></p>' +
                            '<p class="car-card__total">' + euro(c.price * carState.days) + ' for ' + plural(carState.days, 'day') + '</p></div>' +
                            '<button type="button" class="btn btn--tiny" data-reserve-car="' + c.name + '" aria-label="Reserve ' + c.name + '">Reserve</button>' +
                        '</div>' +
                    '</div>' +
                '</li>';
        }).join('');
        $('[data-car-count]').textContent = plural(list.length, 'car') + ' available · prices for ' + plural(carState.days, 'day');
        $('[data-car-title]').textContent = 'Cars at ' + carState.location;
    }

    function initCars() {
        var form = $('[data-form="car"]');
        var loc = $('#car-location'), pickup = $('#car-pickup'), ret = $('#car-return');

        setDates([['#car-pickup', 14], ['#car-return', 21]]);
        persistForm(form, 'car');
        linkDates('#car-pickup', '#car-return', 1)();

        function readForm() {
            carState.location = loc.value.trim() || 'Faro Airport (FAO)';
            carState.days = Math.max(1, daysBetween(pickup.value, ret.value));
        }

        form.addEventListener('submit', function (e) {
            e.preventDefault();
            var ok = validate([
                [loc, required(loc, 'Pick-up location')],
                [pickup, required(pickup, 'Pick-up date')],
                [ret, function () {
                    if (!ret.value) return 'Drop-off date is required.';
                    if (ret.value <= pickup.value) return 'Drop-off must be at least 1 day after pick-up.';
                    return '';
                }]
            ]);
            if (!ok) return;

            readForm();
            var list = $('[data-car-list]');
            list.innerHTML = '';
            withLoading(form, list, SKELETON_CARD, 'Searching…', function () {
                renderCars();
                toast('Showing cars for ' + formatDate(pickup.value) + ' – ' + formatDate(ret.value) + '.');
            });
            $('[data-car-title]').scrollIntoView({ behavior: 'smooth', block: 'start' });
        });

        chipGroup('data-car-filter', function (value) {
            carState.filter = value;
            renderCars();
        });

        $('[data-car-list]').addEventListener('click', function (e) {
            var btn = e.target.closest('[data-reserve-car]');
            if (btn) toast(btn.getAttribute('data-reserve-car') + ' reserved for ' + plural(carState.days, 'day') + '. You pay at pick-up.');
        });

        readForm();
        renderCars();
    }

    /* ============================================================
     * Tours
     * ========================================================== */

    function initTours() {
        var form = $('[data-form="tours"]');
        var dest = $('#tour-destination'), date = $('#tour-date');
        var grid = $('[data-tour-list]');
        var cards = $$('.tour-card');

        setDates([['#tour-date', 10]]);
        persistForm(form, 'tours');

        // Give each card an id so it can be saved
        cards.forEach(function (card) {
            var title = $('.tour-card__title', card).textContent.trim();
            var price = card.getAttribute('data-price');
            var btn = $('[data-save]', card);
            btn.setAttribute('data-save', slug(title));
            btn.addEventListener('click', function () {
                toggleSaved({ id: slug(title), title: title, meta: 'Tour · from ' + euro(+price) + ' per person', route: 'tours' });
            });
        });

        function updateCount() {
            var visible = cards.filter(function (c) { return !c.hidden; }).length;
            $('[data-tour-count]').textContent = plural(visible, 'experience') + ' · free cancellation up to 24h before';
        }

        chipGroup('data-tour-filter', function (value) {
            cards.forEach(function (card) {
                card.hidden = value !== 'all' && card.getAttribute('data-category') !== value;
            });
            updateCount();
        });

        form.addEventListener('submit', function (e) {
            e.preventDefault();
            var ok = validate([
                [dest, required(dest, 'Destination')],
                [date, required(date, 'Date')]
            ]);
            if (!ok) return;
            var people = $('#tour-people');
            var hiddenBefore = cards.map(function (c) { return c.hidden; });
            cards.forEach(function (c) { c.hidden = true; });
            withLoading(form, grid, SKELETON_CARD, 'Checking…', function () {
                cards.forEach(function (c, i) { c.hidden = hiddenBefore[i]; });
                $('[data-tour-title]').textContent = 'Available on ' + formatDate(date.value) + ' in ' + dest.value.split(',')[0];
                toast('Good news: all tours have space for ' + people.options[people.selectedIndex].text + '.');
            });
        });

        $$('[data-book]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                toast('Great choice! We’re holding ' + btn.getAttribute('data-book') + ' for you for 15 minutes.');
            });
        });

        updateCount();
    }

    /* ============================================================
     * Header search (works on every view)
     * ========================================================== */

    function initHeaderSearch() {
        $('[data-header-search]').addEventListener('submit', function (e) {
            e.preventDefault();
            var q = headerInput.value.trim();
            if (!q) {
                headerInput.focus();
                toast('Type a city, hotel or destination to search.');
                return;
            }
            var targets = {
                flight: ['#flight-to', '[data-form="flight"]'],
                car: ['#car-location', '[data-form="car"]'],
                tours: ['#tour-destination', '[data-form="tours"]']
            };
            var t = targets[currentRoute];
            if (t) {
                var input = $(t[0]);
                input.value = q;
                setError(input, '');
                input.dispatchEvent(new Event('input', { bubbles: true }));
                $(t[1]).requestSubmit();
                return;
            }
            // Hotel view: we only list one hotel
            if (/las palmas|albufeira|algarve|portugal|hotel/i.test(q)) {
                toast('1 hotel found: Hotel Las Palmas, Albufeira.');
                $('#hotel-title').focus();
            } else {
                toast('No hotels found for “' + q + '”. Try “Albufeira”.');
            }
        });
    }

    /* ============================================================
     * Init
     * ========================================================== */

    initHotel();
    initFlights();
    initCars();
    initTours();
    initHeaderSearch();
    renderSaved();
    renderBookings();
    route();
})();
