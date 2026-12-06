// Draws Mermaid diagrams (```mermaid blocks in Notion). Mermaid is large, so it is only
// downloaded on pages that actually contain a diagram. A diagram that fails to parse keeps
// its source visible with a short note, instead of breaking the page.

const blocks = [...document.querySelectorAll('pre.mermaid')];

if (blocks.length) {
    const { default: mermaid } = await import('mermaid');

    mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: 'base',
        fontFamily: "'Inter', system-ui, sans-serif",
        // Wide flowcharts keep their natural size and scroll sideways rather than shrinking
        // until the text is unreadable.
        flowchart: { useMaxWidth: false },
        // Gantt charts size themselves from the page, which isn't available while rendering.
        gantt: { useWidth: 740, axisFormat: '%d %b', barHeight: 22, barGap: 6, fontSize: 12, sectionFontSize: 12, leftPadding: 70 },
        themeVariables: {
            darkMode: true,
            background: 'transparent',
            fontSize: '14px',
            primaryColor: '#1c1c1c',
            primaryTextColor: '#fafafa',
            primaryBorderColor: '#3f3f3f',
            secondaryColor: '#1d2a1e',
            secondaryTextColor: '#fafafa',
            secondaryBorderColor: '#4CAF50',
            tertiaryColor: '#101010',
            tertiaryTextColor: '#fafafa',
            tertiaryBorderColor: '#2e2e2e',
            lineColor: '#a1a1a1',
            textColor: '#d4d4d4',
            mainBkg: '#1c1c1c',
            nodeBorder: '#3f3f3f',
            clusterBkg: '#141414',
            clusterBorder: '#2e2e2e',
            edgeLabelBackground: '#0a0a0a',
            actorBkg: '#1c1c1c',
            actorBorder: '#3f3f3f',
            actorTextColor: '#fafafa',
            signalColor: '#d4d4d4',
            signalTextColor: '#d4d4d4',
            noteBkgColor: '#1d2a1e',
            noteTextColor: '#fafafa',
            noteBorderColor: '#4CAF50',
            pie1: '#4CAF50',
            pie2: '#5c7cfa',
            pie3: '#e0a43a',
            pie4: '#a1a1a1',
            pieStrokeColor: '#0a0a0a',
            pieTitleTextColor: '#fafafa',
            pieSectionTextColor: '#0a0a0a',
            pieLegendTextColor: '#d4d4d4',
            gridColor: '#2e2e2e',
            todayLineColor: '#4CAF50',
            sectionBkgColor: 'rgba(255, 255, 255, 0.03)',
            altSectionBkgColor: 'transparent',
            sectionBkgColor2: 'rgba(255, 255, 255, 0.03)',
            taskBkgColor: '#2e5d31',
            taskBorderColor: '#4CAF50',
            taskTextColor: '#fafafa',
            taskTextLightColor: '#fafafa',
            taskTextDarkColor: '#fafafa',
            taskTextOutsideColor: '#d4d4d4',
            activeTaskBkgColor: '#3a4a7a',
            activeTaskBorderColor: '#5c7cfa',
            doneTaskBkgColor: '#2e2e2e',
            doneTaskBorderColor: '#525252',
            critBkgColor: '#6b2b2b',
            critBorderColor: '#e57373',
            excludeBkgColor: '#141414',
        },
    });

    for (const [i, pre] of blocks.entries()) {
        const source = pre.textContent ?? '';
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
            pre.replaceWith(figure);
        } catch {
            document.getElementById(id)?.remove();
            document.getElementById(`d${id}`)?.remove();
            pre.classList.add('mermaid-error');
            pre.setAttribute('data-error', "This diagram couldn't be drawn. Its source is shown instead.");
        }
    }
}
