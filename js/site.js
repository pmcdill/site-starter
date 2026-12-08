/* CORE FILE: comes from pmcdill/site-starter. Put site-specific scripts in a separate file.
   Mobile menu, nav shadow, scroll reveals, gallery lightbox, contact form.
   No dependencies. Motion is skipped when the visitor prefers reduced motion. */
(function () {
  'use strict';
  var doc = document.documentElement;
  doc.classList.remove('no-js');
  doc.classList.add('js');
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };

  /* ---------- Nav: shadow on scroll + mobile menu ---------- */
  var nav = $('.nav');
  var toggle = $('.nav-toggle');
  function setOpen(open) {
    if (!nav || !toggle) return;
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  if (toggle) {
    toggle.addEventListener('click', function () { setOpen(toggle.getAttribute('aria-expanded') !== 'true'); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) { setOpen(false); toggle.focus(); }
    });
    document.addEventListener('click', function (e) { if (nav.classList.contains('is-open') && !nav.contains(e.target)) setOpen(false); });
    window.addEventListener('resize', function () { if (window.innerWidth > 860) setOpen(false); });
  }
  var ticking = false;
  function onScroll() { ticking = false; if (nav) nav.classList.toggle('is-scrolled', (window.scrollY || 0) > 8); }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  /* ---------- Scroll reveal ---------- */
  var revealEls = $$('[data-reveal] > *');
  if (!reduce && 'IntersectionObserver' in window) {
    revealEls.forEach(function (el) { el.classList.add('reveal'); });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var i = [].indexOf.call(en.target.parentNode.children, en.target);
        en.target.style.transitionDelay = Math.min(i, 5) * 70 + 'ms';
        en.target.classList.add('is-in');
        io.unobserve(en.target);
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });
    revealEls.forEach(function (el) { io.observe(el); });
  }

  /* ---------- Events: hide ones that ended before today (between deploys) ---------- */
  var d = new Date();
  var today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  $$('[data-events]').forEach(function (list) {
    var left = 0;
    $$('[data-end]', list).forEach(function (ev) { if (ev.dataset.end < today) ev.hidden = true; else left++; });
    var empty = list.nextElementSibling;
    if (!left && !$('li:not([data-end])', list) && empty && empty.classList.contains('events-empty')) empty.hidden = false;
  });

  /* ---------- Gallery lightbox ---------- */
  var lb = $('#lightbox');
  var state = null;
  function render() {
    var imgs = state.imgs, k = state.index;
    var big = imgs[k].cloneNode();
    big.removeAttribute('loading');
    big.removeAttribute('class');
    $('.lb-photo', lb).replaceChildren(big);
    $('.lb-count', lb).textContent = state.title + ' · Photo ' + (k + 1) + ' of ' + imgs.length;
    var many = imgs.length > 1;
    $('.lb-prev', lb).hidden = !many;
    $('.lb-next', lb).hidden = !many;
  }
  function step(d) { state.index = (state.index + d + state.imgs.length) % state.imgs.length; render(); }
  if (lb && lb.showModal) {
    $$('[data-gallery]').forEach(function (g) {
      var imgs = $$('.thumb img', g);
      $$('.thumb', g).forEach(function (btn, i) {
        btn.addEventListener('click', function () {
          state = { imgs: imgs, index: i, title: g.dataset.title || 'Photos', opener: btn };
          render();
          lb.showModal();
          $('.lb-close', lb).focus();
        });
      });
    });
    $('.lb-close', lb).addEventListener('click', function () { lb.close(); });
    $('.lb-prev', lb).addEventListener('click', function () { step(-1); });
    $('.lb-next', lb).addEventListener('click', function () { step(1); });
    lb.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key === 'ArrowRight') step(1);
    });
    lb.addEventListener('click', function (e) { if (e.target === lb || e.target.classList.contains('lb-stage')) lb.close(); });
    lb.addEventListener('close', function () { if (state && state.opener) state.opener.focus(); state = null; });
  } else {
    $$('.thumb').forEach(function (b) { b.style.cursor = 'default'; });
  }

  /* ---------- Contact form ----------
     Posts to the form service in site.json (form.action) with fetch, shows the result inline.
     Without JS it falls back to a normal POST. */
  var form = $('#contact-form');
  if (form) {
    form.noValidate = true; // our inline messages replace the browser's bubbles
    var status = $('.form-status', form);
    var msgs = {
      name: 'Enter your name.',
      email: 'Enter an email address like name@example.com.',
      message: 'Write a short message.'
    };
    function showError(el, msg) {
      var field = el.closest('.field'), err = document.getElementById(el.id + '-err');
      if (!field || !err) return;
      field.classList.toggle('has-error', !!msg);
      err.hidden = !msg;
      err.textContent = msg || '';
      if (msg) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
    }
    form.addEventListener('input', function (e) {
      if (e.target.getAttribute('aria-invalid') === 'true' && e.target.checkValidity()) showError(e.target, '');
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var invalid = $$('input, textarea, select', form).filter(function (el) {
        var bad = !el.checkValidity();
        showError(el, bad ? (msgs[el.name] || el.validationMessage) : '');
        return bad;
      });
      if (invalid.length) { invalid[0].focus(); return; }
      var hp = $('.hp input', form);
      var btn = $('button[type="submit"]', form);
      if (hp && hp.value) { done(); return; } // a bot filled the hidden field
      if (form.hasAttribute('data-unconnected')) { status.classList.add('is-error'); status.textContent = 'This form isn’t connected yet (set form.action in site.json).'; return; }
      btn.disabled = true;
      status.classList.remove('is-error');
      status.textContent = 'Sending…';
      fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } })
        .then(function (r) { if (!r.ok) throw new Error(r.status); done(); })
        .catch(function () {
          btn.disabled = false;
          status.classList.add('is-error');
          status.textContent = 'Sorry, that didn’t send. Please try again, or contact us by phone or email.';
        });
      function done() {
        form.classList.add('is-sent');
        status.textContent = form.dataset.success || 'Thanks! We’ll be in touch soon.';
        status.setAttribute('tabindex', '-1');
        status.focus();
      }
    });
  }
})();
