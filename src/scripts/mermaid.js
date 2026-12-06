// Draws Mermaid diagrams (```mermaid blocks in Notion). Mermaid is large, so it is only
// downloaded on pages that actually contain a diagram. A diagram that fails to parse keeps
// its source visible with a short note, instead of breaking the page.

const blocks = [...document.querySelectorAll('pre.mermaid')];

const DARK = {
    darkMode: true,
    background: 'transparent',
    fontSize: '14px',
    primaryColor: '#161616',
    primaryTextColor: '#e8e8e8',
    primaryBorderColor: '#3a3a3a',
    secondaryColor: '#1d2a1e',
    secondaryTextColor: '#e8e8e8',
    secondaryBorderColor: '#4CAF50',
    tertiaryColor: '#101010',
    tertiaryTextColor: '#e8e8e8',
    tertiaryBorderColor: '#2a2a2a',
    lineColor: '#8a8a8a',
    textColor: '#cfcfcf',
    mainBkg: '#161616',
    nodeBorder: '#3a3a3a',
    clusterBkg: '#0f0f0f',
    clusterBorder: '#2a2a2a',
    edgeLabelBackground: '#0b0b0b',
    actorBkg: '#161616',
    actorBorder: '#3a3a3a',
    actorTextColor: '#e8e8e8',
    signalColor: '#cfcfcf',
    signalTextColor: '#cfcfcf',
    noteBkgColor: '#1d2a1e',
    noteTextColor: '#e8e8e8',
    noteBorderColor: '#4CAF50',
    pie1: '#4CAF50',
    pie2: '#5c7cfa',
    pie3: '#e0a43a',
    pie4: '#8a8a8a',
    pieStrokeColor: '#050505',
    pieTitleTextColor: '#e8e8e8',
    pieSectionTextColor: '#050505',
    pieLegendTextColor: '#cfcfcf',
    gridColor: '#2a2a2a',
    todayLineColor: '#4CAF50',
    sectionBkgColor: 'rgba(255, 255, 255, 0.03)',
    altSectionBkgColor: 'transparent',
    sectionBkgColor2: 'rgba(255, 255, 255, 0.03)',
    taskBkgColor: '#2e5d31',
    taskBorderColor: '#4CAF50',
    taskTextColor: '#e8e8e8',
    taskTextLightColor: '#e8e8e8',
    taskTextDarkColor: '#e8e8e8',
    taskTextOutsideColor: '#cfcfcf',
    activeTaskBkgColor: '#3a4a7a',
    activeTaskBorderColor: '#5c7cfa',
    doneTaskBkgColor: '#2a2a2a',
    doneTaskBorderColor: '#5a5a5a',
    critBkgColor: '#6b2b2b',
    critBorderColor: '#e57373',
    excludeBkgColor: '#0f0f0f',
};

const LIGHT = {
    ...DARK,
    darkMode: false,
    primaryColor: '#f5f5f5',
    primaryTextColor: '#171717',
    primaryBorderColor: '#c8c8c8',
    secondaryColor: '#e8f5e9',
    secondaryTextColor: '#171717',
    secondaryBorderColor: '#2e7d32',
    tertiaryColor: '#fafafa',
    tertiaryTextColor: '#171717',
    tertiaryBorderColor: '#dcdcdc',
    lineColor: '#666666',
    textColor: '#333333',
    mainBkg: '#f5f5f5',
    nodeBorder: '#c8c8c8',
    clusterBkg: '#fafafa',
    clusterBorder: '#dcdcdc',
    edgeLabelBackground: '#ffffff',
    actorBkg: '#f5f5f5',
    actorBorder: '#c8c8c8',
    actorTextColor: '#171717',
    signalColor: '#333333',
    signalTextColor: '#333333',
    noteBkgColor: '#e8f5e9',
    noteTextColor: '#171717',
    noteBorderColor: '#2e7d32',
    pie1: '#2e7d32',
    pieStrokeColor: '#ffffff',
    pieTitleTextColor: '#171717',
    pieSectionTextColor: '#ffffff',
    pieLegendTextColor: '#333333',
    gridColor: '#dcdcdc',
    todayLineColor: '#2e7d32',
    sectionBkgColor: 'rgba(0, 0, 0, 0.03)',
    sectionBkgColor2: 'rgba(0, 0, 0, 0.03)',
    taskBkgColor: '#a5d6a7',
    taskBorderColor: '#2e7d32',
    taskTextColor: '#171717',
    taskTextLightColor: '#171717',
    taskTextDarkColor: '#171717',
    taskTextOutsideColor: '#333333',
    activeTaskBkgColor: '#bac8ff',
    activeTaskBorderColor: '#5c7cfa',
    doneTaskBkgColor: '#e0e0e0',
    doneTaskBorderColor: '#9e9e9e',
    critBkgColor: '#ffcdd2',
    critBorderColor: '#e57373',
    excludeBkgColor: '#f0f0f0',
};

if (blocks.length) {
    const { default: mermaid } = await import('mermaid');

    const variables = () => (document.documentElement.dataset.theme === 'light' ? LIGHT : DARK);
    const sources = blocks.map((pre) => pre.textContent ?? '');
    // One slot per diagram: the <pre> until drawn, then the <figure>.
    const slots = [...blocks];
    const init = () => mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: 'base',
        fontFamily: "'Inter', system-ui, sans-serif",
        // Wide flowcharts keep their natural size and scroll sideways rather than shrinking
        // until the text is unreadable.
        flowchart: { useMaxWidth: false },
        // Gantt charts size themselves from the page, which isn't available while rendering.
        gantt: { useWidth: 740, axisFormat: '%d %b', barHeight: 22, barGap: 6, fontSize: 12, sectionFontSize: 12, leftPadding: 70 },
        themeVariables: variables(),
    });

    async function renderAll() {
        init();
        for (const [i, slot] of slots.entries()) {
            const source = sources[i];
            const id = `mermaid-diagram-${i}`;
            try {
                if (!(await mermaid.parse(source, { suppressErrors: true }))) {
                    throw new Error('invalid diagram');
                }
                const { svg, bindFunctions } = await mermaid.render(id, source);
                const figure = document.createElement('figure');
                figure.className = 'mermaid-diagram';
                figure.innerHTML = svg;
                bindFunctions?.(figure);
                slot.replaceWith(figure);
                slots[i] = figure;
            } catch {
                document.getElementById(id)?.remove();
                document.getElementById(`d${id}`)?.remove();
                if (slot.tagName === 'PRE') {
                    slot.classList.add('mermaid-error');
                    slot.setAttribute('data-error', "This diagram couldn't be drawn. Its source is shown instead.");
                }
            }
        }
    }

    await renderAll();
    // Diagrams bake their colours into the SVG, so draw them again when the theme changes.
    window.addEventListener('themechange', renderAll);
}
