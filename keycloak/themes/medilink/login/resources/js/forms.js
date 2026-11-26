/*
 * MediLink login theme: inline validation for register and update-password.
 * Checks a field when it loses focus, re-checks it while the person corrects it,
 * and checks everything on submit. The server stays the source of truth: its errors
 * render in the same slot under each field.
 */
(function () {
  'use strict';

  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var MIN_PASSWORD = 8;

  function setup(form) {
    var msgs = {
      required: form.getAttribute('data-msg-required') || 'Fill in this field to continue.',
      email: form.getAttribute('data-msg-email') || 'Enter an email like name@example.com.',
      short: form.getAttribute('data-msg-short') || 'Use at least 8 characters.',
      match: form.getAttribute('data-msg-match') || 'The two passwords are different.'
    };
    var inputs = Array.prototype.slice.call(form.querySelectorAll('[data-validate]'));

    function rule(input) {
      var kind = input.getAttribute('data-validate');
      var v = input.value;
      if (input.required && !v.trim()) return msgs.required;
      if (kind === 'email' && v && !EMAIL.test(v.trim())) return msgs.email;
      if (kind === 'password' && v && v.length < MIN_PASSWORD) return msgs.short;
      if (kind === 'password-confirm') {
        var other = document.getElementById(input.getAttribute('data-match') || 'password');
        if (other && v && v !== other.value) return msgs.match;
      }
      return '';
    }

    function show(input, message) {
      var field = input.closest('.ml-field');
      if (!field) return;
      var id = 'input-error-' + input.id;
      var err = document.getElementById(id);
      var hint = field.querySelector('.ml-hint');
      if (message) {
        if (!err) {
          err = document.createElement('p');
          err.id = id;
          err.className = 'ml-error';
          err.setAttribute('aria-live', 'polite');
          field.appendChild(err);
        }
        err.textContent = message;
        if (hint) hint.hidden = true;
        field.classList.add('ml-field-invalid');
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', id);
      } else {
        if (err) err.remove();
        field.classList.remove('ml-field-invalid');
        input.removeAttribute('aria-invalid');
        if (hint) {
          hint.hidden = false;
          input.setAttribute('aria-describedby', hint.id);
        } else {
          input.removeAttribute('aria-describedby');
        }
      }
    }

    inputs.forEach(function (input) {
      var touched = false;
      input.addEventListener('blur', function () {
        if (!input.value && !touched) return; // don't scold an empty field the person just tabbed through
        touched = true;
        show(input, rule(input));
      });
      input.addEventListener('input', function () {
        touched = touched || !!input.value;
        // While correcting: update as they type once the field is flagged.
        if (input.getAttribute('aria-invalid') === 'true') show(input, rule(input));
        // A new password re-checks its confirmation.
        if (input.getAttribute('data-validate') === 'password') {
          var confirm = form.querySelector('[data-validate="password-confirm"]');
          if (confirm && confirm.value) show(confirm, rule(confirm));
        }
      });
    });

    form.addEventListener('submit', function (e) {
      var submitter = e.submitter;
      if (submitter && submitter.hasAttribute('data-skip-validation')) return;
      var first = null;
      inputs.forEach(function (input) {
        if (input.disabled) return;
        var m = rule(input);
        show(input, m);
        if (m && !first) first = input;
      });
      if (first) {
        e.preventDefault();
        first.focus();
      }
    });
  }

  function init() {
    var forms = document.querySelectorAll('form[data-msg-required]');
    for (var i = 0; i < forms.length; i++) setup(forms[i]);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
