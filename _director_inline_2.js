
/* Eden Director Portal — tactile feedback for navigation and action buttons */
(function () {
    if (window.__directorButtonMotionReady) return;
    window.__directorButtonMotionReady = true;
    const selector = '.nav-btn, .btn-modern, button, [role="button"]';

    document.addEventListener('pointerdown', function (event) {
        const button = event.target.closest(selector);
        if (!button || button.disabled || button.getAttribute('aria-disabled') === 'true') return;
        const rect = button.getBoundingClientRect();
        const diameter = Math.max(rect.width, rect.height) * 1.7;
        const ripple = document.createElement('span');
        ripple.className = 'director-ripple';
        ripple.style.width = diameter + 'px';
        ripple.style.height = diameter + 'px';
        ripple.style.left = (event.clientX - rect.left - diameter / 2) + 'px';
        ripple.style.top = (event.clientY - rect.top - diameter / 2) + 'px';
        button.appendChild(ripple);
        ripple.addEventListener('animationend', () => ripple.remove(), { once: true });
        button.classList.remove('director-clicked');
        void button.offsetWidth;
        button.classList.add('director-clicked');
        window.setTimeout(() => button.classList.remove('director-clicked'), 320);
    }, { passive: true });

    document.addEventListener('keydown', function (event) {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        const button = event.target.closest(selector);
        if (!button || button.disabled) return;
        button.classList.remove('director-clicked');
        void button.offsetWidth;
        button.classList.add('director-clicked');
        window.setTimeout(() => button.classList.remove('director-clicked'), 320);
    });
})();
