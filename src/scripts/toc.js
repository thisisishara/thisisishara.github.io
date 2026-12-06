// Highlights the "On this page" link for the section being read. The active section is the
// last heading above a line near the top of the viewport; it's recalculated only when a
// heading crosses that line (IntersectionObserver), not on every scroll event.

const tocs = [...document.querySelectorAll('[data-toc]')];
const links = tocs.flatMap((toc) => [...toc.querySelectorAll('a[href^="#"]')]);
const ids = [...new Set(links.map((a) => decodeURIComponent(a.hash.slice(1))))];
const headings = ids.map((id) => document.getElementById(id)).filter(Boolean);
const current = document.querySelector('[data-toc-current]');
const bar = document.querySelector('details.toc-bar');

const LINE = 0.3; // fraction of the viewport height

function setActive(id) {
    for (const a of links) a.toggleAttribute('data-active', decodeURIComponent(a.hash.slice(1)) === id);
    if (current) current.textContent = headings.find((h) => h.id === id)?.textContent ?? '';
}

function update() {
    const line = window.innerHeight * LINE;
    let active = headings[0];
    for (const h of headings) {
        if (h.getBoundingClientRect().top <= line) active = h;
        else break;
    }
    // At the very bottom, short last sections can't reach the line, so pick the last heading
    // that's on screen.
    const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
    if (atBottom) {
        const visible = headings.filter((h) => h.getBoundingClientRect().top < window.innerHeight);
        active = visible.at(-1) ?? active;
    }
    setActive(active?.id);
}

if (headings.length) {
    const observer = new IntersectionObserver(update, { rootMargin: `0px 0px -${(1 - LINE) * 100}% 0px` });
    headings.forEach((h) => observer.observe(h));

    // Catches the end of the article, where the bottom-of-page rule applies.
    const end = document.querySelector('[data-article-end]');
    if (end) new IntersectionObserver(update).observe(end);

    // Diagrams and images that finish loading move headings without them crossing the line.
    const body = document.querySelector('.prose');
    if (body) new ResizeObserver(update).observe(body);

    // Close the mobile bar after jumping to a section.
    bar?.addEventListener('click', (e) => {
        if (e.target instanceof Element && e.target.closest('a')) bar.open = false;
    });

    update();
}
