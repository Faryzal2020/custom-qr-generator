/**
 * Main application logic for Custom QR Code Generator
 */

document.addEventListener('DOMContentLoaded', () => {
    // UI Elements
    const elements = {
        textInput: document.getElementById('text-input'),
        ecc: document.getElementById('ecc'),
        format: document.getElementById('format'),
        border: document.getElementById('border'),
        scale: document.getElementById('scale'),
        versionMin: document.getElementById('version-min'),
        versionMax: document.getElementById('version-max'),
        mask: document.getElementById('mask'),
        boostEcc: document.getElementById('boost-ecc'),
        colorBg: document.getElementById('color-bg'),
        colorQr: document.getElementById('color-qr'),
        colorCorner: document.getElementById('color-corner'),
        qrContainer: document.getElementById('qr-container'),
        downloadBtn: document.getElementById('download-btn'),
        errorMessage: document.getElementById('error-message'),
        stats: document.getElementById('stats')
    };

    // Color Inputs Display Update
    const colorSwatches = [
        { el: elements.colorBg, display: elements.colorBg.nextElementSibling },
        { el: elements.colorQr, display: elements.colorQr.nextElementSibling },
        { el: elements.colorCorner, display: elements.colorCorner.nextElementSibling }
    ];

    colorSwatches.forEach(({ el, display }) => {
        el.addEventListener('input', () => {
            display.textContent = el.value.toUpperCase();
            debouncedUpdate();
        });
    });

    // Add event listeners to all controls
    const inputs = Object.values(elements).filter(el =>
        el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA'
    );

    // We update instantly on format change, download doesn't need re-render right away but updates format
    inputs.forEach(input => {
        if (input.type === 'color') return; // Handled above
        input.addEventListener('input', () => debouncedUpdate());
        input.addEventListener('change', () => updateQRCode());
    });

    // Set some default text
    elements.textInput.value = "https://github.com";

    // Debounce to prevent lag during fast typing
    let debounceTimer;
    function debouncedUpdate() {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(updateQRCode, 100);
    }

    // Helper: is a coordinate inside the corner finder squares?
    function isCorner(x, y, size) {
        // Top-Left
        if (x < 7 && y < 7) return true;
        // Top-Right
        if (x >= size - 7 && y < 7) return true;
        // Bottom-Left
        if (x < 7 && y >= size - 7) return true;

        return false;
    }

    function updateQRCode() {
        // Hide error
        elements.errorMessage.classList.add('hidden');
        elements.errorMessage.textContent = '';

        const text = elements.textInput.value;
        if (!text) {
            elements.qrContainer.innerHTML = '<p style="color:var(--text-muted)">Enter text to generate</p>';
            elements.stats.textContent = 'Awaiting input';
            elements.downloadBtn.disabled = true;
            return;
        }

        elements.downloadBtn.disabled = false;

        try {
            // Get Parameters
            const eccLevels = {
                LOW: qrcodegen.QrCode.Ecc.LOW,
                MEDIUM: qrcodegen.QrCode.Ecc.MEDIUM,
                QUARTILE: qrcodegen.QrCode.Ecc.QUARTILE,
                HIGH: qrcodegen.QrCode.Ecc.HIGH
            };
            const eccObj = eccLevels[elements.ecc.value];
            const border = parseInt(elements.border.value, 10) || 0;
            const scale = parseInt(elements.scale.value, 10) || 1;
            const vMin = parseInt(elements.versionMin.value, 10) || 1;
            const vMax = parseInt(elements.versionMax.value, 10) || 40;
            const mask = parseInt(elements.mask.value, 10);
            const boostEcc = elements.boostEcc.checked;

            const format = elements.format.value;
            const bgHex = elements.colorBg.value;
            const qrHex = elements.colorQr.value;
            const cornerHex = elements.colorCorner.value;

            // Generate
            const segs = qrcodegen.QrSegment.makeSegments(text);
            const qr = qrcodegen.QrCode.encodeSegments(segs, eccObj, vMin, vMax, mask, boostEcc);

            // Update stats
            elements.stats.textContent = `Version ${qr.version} (${qr.size}x${qr.size})`;

            // Render
            elements.qrContainer.innerHTML = '';

            if (format === 'vector') {
                const svg = toSvgString(qr, border, bgHex, qrHex, cornerHex);
                elements.qrContainer.innerHTML = svg;
                // Set svg size to be visible nicely
                const svgEl = elements.qrContainer.querySelector('svg');
                svgEl.style.width = '100%';
                svgEl.style.maxWidth = '400px';
                svgEl.style.height = 'auto';
            } else {
                const canvas = toCanvas(qr, scale, border, bgHex, qrHex, cornerHex);
                elements.qrContainer.appendChild(canvas);
            }
        } catch (e) {
            elements.errorMessage.textContent = e.message || 'Failed to generate QR code';
            elements.errorMessage.classList.remove('hidden');
            elements.downloadBtn.disabled = true;
        }
    }

    function toSvgString(qr, border, lightColor, darkColor, cornerColor) {
        if (border < 0) border = 0;
        let partsMain = [];
        let partsCorner = [];
        const size = qr.size;

        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                if (qr.getModule(x, y)) {
                    // Check if it's a corner module
                    if (isCorner(x, y, size)) {
                        partsCorner.push(`M${x + border},${y + border}h1v1h-1z`);
                    } else {
                        partsMain.push(`M${x + border},${y + border}h1v1h-1z`);
                    }
                }
            }
        }

        let paths = '';
        if (partsMain.length > 0) {
            paths += `<path d="${partsMain.join(" ")}" fill="${darkColor}"/>`;
        }
        if (partsCorner.length > 0) {
            paths += `<path d="${partsCorner.join(" ")}" fill="${cornerColor}"/>`;
        }

        const viewBox = size + border * 2;
        return `
            <svg xmlns="http://www.w3.org/2000/svg" version="1.1" viewBox="0 0 ${viewBox} ${viewBox}" stroke="none">
                <rect width="100%" height="100%" fill="${lightColor}"/>
                ${paths}
            </svg>
        `;
    }

    function toCanvas(qr, scale, border, lightColor, darkColor, cornerColor) {
        if (scale <= 0) scale = 1;
        if (border < 0) border = 0;

        const canvas = document.createElement("canvas");
        const size = qr.size;
        const width = (size + border * 2) * scale;
        canvas.width = width;
        canvas.height = width;
        const ctx = canvas.getContext("2d");

        // Fill background
        ctx.fillStyle = lightColor;
        ctx.fillRect(0, 0, width, width);

        // Draw modules
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                if (qr.getModule(x, y)) {
                    ctx.fillStyle = isCorner(x, y, size) ? cornerColor : darkColor;
                    ctx.fillRect((x + border) * scale, (y + border) * scale, scale, scale);
                }
            }
        }
        return canvas;
    }

    // Download functionality
    elements.downloadBtn.addEventListener('click', () => {
        const format = elements.format.value;
        const link = document.createElement('a');

        if (format === 'vector') {
            const svgEl = elements.qrContainer.querySelector('svg');
            if (!svgEl) return;
            // Serialize SVG
            const serializer = new XMLSerializer();
            let source = serializer.serializeToString(svgEl);
            // Add name spaces
            if (!source.match(/^<svg[^>]+xmlns="http\:\/\/www\.w3\.org\/2000\/svg"/)) {
                source = source.replace(/^<svg/, '<svg xmlns="http://www.w3.org/2000/svg"');
            }
            if (!source.match(/^<svg[^>]+"http\:\/\/www\.w3\.org\/1999\/xlink"/)) {
                source = source.replace(/^<svg/, '<svg xmlns:xlink="http://www.w3.org/1999/xlink"');
            }
            // Add xml declaration
            source = '<?xml version="1.0" standalone="no"?>\r\n' + source;
            const url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(source);
            link.href = url;
            link.download = "qrcode.svg";
        } else {
            const canvasEl = elements.qrContainer.querySelector('canvas');
            if (!canvasEl) return;
            link.href = canvasEl.toDataURL("image/png");
            link.download = "qrcode.png";
        }

        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    });

    // Initial render
    updateQRCode();
});
