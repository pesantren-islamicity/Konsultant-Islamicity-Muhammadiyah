import { ProductiveWaqfAsset } from '../types';

/**
 * Utility to convert an SVG element (e.g. D3 generated chart) into a high-resolution PNG image
 * with crisp fonts, proper styling, and optional brand watermark.
 */
export async function exportSvgToPng(
  svgElement: SVGSVGElement,
  fileName: string,
  chartTitle: string,
  scale: number = 2.5
): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      const clone = svgElement.cloneNode(true) as SVGSVGElement;
      
      // Ensure SVG has proper XML namespaces and styles
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');

      const bbox = svgElement.getBoundingClientRect();
      const svgWidth = bbox.width || 600;
      const svgHeight = bbox.height || 360;

      // Invert dark mode fills to clean high-contrast presentation colors for printable PNG
      const textElements = clone.querySelectorAll('text');
      textElements.forEach(el => {
        const fill = el.getAttribute('fill') || window.getComputedStyle(el).fill;
        if (fill === 'rgb(255, 255, 255)' || fill === '#ffffff' || fill === '#fff') {
          el.setAttribute('fill', '#0f172a');
        }
      });

      const serializer = new XMLSerializer();
      let svgString = serializer.serializeToString(clone);
      // Clean up potential unclosed tags or invalid entities
      svgString = '<?xml version="1.0" standalone="no"?>\r\n' + svgString;

      const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
      const URL = window.URL || window.webkitURL || window;
      const blobURL = URL.createObjectURL(svgBlob);

      const img = new Image();
      img.onload = () => {
        const topPadding = 60;
        const bottomPadding = 40;
        const canvas = document.createElement('canvas');
        canvas.width = svgWidth * scale;
        canvas.height = (svgHeight + topPadding + bottomPadding) * scale;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(blobURL);
          reject(new Error('Canvas context not available'));
          return;
        }

        // Draw crisp background
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Draw Header Banner
        ctx.save();
        ctx.scale(scale, scale);

        // Header Green Bar
        ctx.fillStyle = '#047857';
        ctx.fillRect(0, 0, svgWidth, 4);

        // Title text
        ctx.font = 'bold 15px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = '#0f172a';
        ctx.fillText(chartTitle, 16, 32);

        // Subtitle
        ctx.font = '11px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = '#64748b';
        ctx.fillText('Laporan Transparansi Donatur · Majelis Pendayagunaan Wakaf PP Muhammadiyah', 16, 48);

        // Draw the Chart SVG
        ctx.drawImage(img, 0, topPadding, svgWidth, svgHeight);

        // Footer Brand watermark & timestamp
        ctx.font = '10px monospace';
        ctx.fillStyle = '#94a3b8';
        const dateStr = new Date().toLocaleDateString('id-ID', { year: 'numeric', month: 'long', day: 'numeric' });
        ctx.fillText(`M-Chain Verified · Diekspor pada: ${dateStr}`, 16, svgHeight + topPadding + 24);
        ctx.restore();

        // Convert to PNG data URL and trigger download
        const pngUrl = canvas.toDataURL('image/png', 1.0);
        const link = document.createElement('a');
        link.download = `${fileName}_${new Date().toISOString().slice(0, 10)}.png`;
        link.href = pngUrl;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        URL.revokeObjectURL(blobURL);
        resolve();
      };

      img.onerror = (e) => {
        URL.revokeObjectURL(blobURL);
        reject(e);
      };

      img.src = blobURL;
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Generates and triggers high-resolution PDF print of the Waqf Impact Report for donors
 * without relying on window.open to prevent sandbox iframe popup blockers.
 */
export function exportWaqfImpactReportPDF(options: {
  productiveAssets: ProductiveWaqfAsset[];
  totalBeneficiaries: number;
  totalYield: number;
  totalValuation: number;
  avgYieldPercentage: string;
}): void {
  const {
    productiveAssets,
    totalBeneficiaries,
    totalYield,
    totalValuation,
    avgYieldPercentage
  } = options;

  const dateStr = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  const assetRows = productiveAssets.map((asset, idx) => `
    <tr>
      <td style="padding: 8px 10px; border-bottom: 1px solid #e2e8f0; font-family: monospace; font-size: 11px;">${idx + 1}</td>
      <td style="padding: 8px 10px; border-bottom: 1px solid #e2e8f0;">
        <div style="font-weight: bold; color: #0f172a; font-size: 12px;">${asset.name}</div>
        <div style="font-size: 10px; color: #64748b;">${asset.location} · ${asset.branchPwm}</div>
      </td>
      <td style="padding: 8px 10px; border-bottom: 1px solid #e2e8f0; font-size: 11px; color: #334155;">${asset.category}</td>
      <td style="padding: 8px 10px; border-bottom: 1px solid #e2e8f0; text-align: right; font-family: monospace; font-size: 11px;">
        Rp ${(asset.valuationAmount / 1000000000).toFixed(1)} M
      </td>
      <td style="padding: 8px 10px; border-bottom: 1px solid #e2e8f0; text-align: right; font-family: monospace; font-weight: bold; color: #047857; font-size: 11px;">
        Rp ${(asset.annualNetYield / 1000000000).toFixed(2)} M
      </td>
      <td style="padding: 8px 10px; border-bottom: 1px solid #e2e8f0; text-align: center; font-family: monospace; font-size: 11px; font-weight: bold; color: #d97706;">
        ${asset.yieldPercentage}%
      </td>
      <td style="padding: 8px 10px; border-bottom: 1px solid #e2e8f0; text-align: right; font-family: monospace; font-size: 11px;">
        ${asset.beneficiariesServed.toLocaleString('id-ID')} jiwa
      </td>
      <td style="padding: 8px 10px; border-bottom: 1px solid #e2e8f0; font-family: monospace; font-size: 10px; color: #047857;">
        Blok #${asset.blockchainRecord.blockNumber}
      </td>
    </tr>
  `).join('');

  const htmlContent = `
    <!DOCTYPE html>
    <html lang="id">
    <head>
      <meta charset="UTF-8">
      <title>Laporan Transparansi Dampak Wakaf Produktif - Muhammadiyah</title>
      <style>
        @page {
          size: A4 portrait;
          margin: 12mm 15mm;
        }
        body {
          font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
          color: #0f172a;
          margin: 0;
          padding: 0;
          background: #ffffff;
          line-height: 1.5;
        }
        .report-header {
          border-bottom: 3px double #047857;
          padding-bottom: 14px;
          margin-bottom: 18px;
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
        }
        .brand-title {
          font-size: 18px;
          font-weight: 900;
          color: #047857;
          letter-spacing: 0.5px;
          text-transform: uppercase;
        }
        .sub-brand {
          font-size: 12px;
          font-weight: 700;
          color: #334155;
          margin-top: 2px;
        }
        .bwi-info {
          font-size: 10px;
          color: #64748b;
          margin-top: 3px;
        }
        .meta-box {
          text-align: right;
          font-size: 11px;
          color: #475569;
        }
        .doc-badge {
          display: inline-block;
          background: #ecfdf5;
          color: #047857;
          font-family: monospace;
          font-size: 10px;
          font-weight: bold;
          padding: 3px 8px;
          border-radius: 4px;
          border: 1px solid #a7f3d0;
          margin-bottom: 4px;
        }
        .headline-section {
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 8px;
          padding: 14px;
          margin-bottom: 18px;
        }
        .headline-title {
          font-size: 14px;
          font-weight: 800;
          color: #0f172a;
          margin-bottom: 4px;
        }
        .headline-desc {
          font-size: 11px;
          color: #475569;
          margin-bottom: 12px;
        }
        .kpi-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 10px;
        }
        .kpi-card {
          background: #ffffff;
          border: 1px solid #cbd5e1;
          border-radius: 6px;
          padding: 10px;
          text-align: center;
        }
        .kpi-label {
          font-size: 10px;
          color: #64748b;
          text-transform: uppercase;
          font-weight: 600;
        }
        .kpi-val {
          font-size: 16px;
          font-weight: 900;
          font-family: monospace;
          color: #047857;
          margin-top: 4px;
        }
        .kpi-sub {
          font-size: 9px;
          color: #94a3b8;
          margin-top: 2px;
        }
        .section-title {
          font-size: 13px;
          font-weight: 800;
          color: #0f172a;
          border-left: 4px solid #047857;
          padding-left: 8px;
          margin: 18px 0 10px 0;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 8px;
          font-size: 11px;
        }
        th {
          background: #047857;
          color: #ffffff;
          font-weight: bold;
          text-align: left;
          padding: 8px 10px;
          font-size: 10px;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }
        .blockchain-seal {
          margin-top: 20px;
          background: #f1f5f9;
          border: 1px solid #cbd5e1;
          border-radius: 6px;
          padding: 10px 14px;
          font-family: monospace;
          font-size: 10px;
          color: #334155;
        }
        .seal-title {
          font-weight: bold;
          color: #047857;
          margin-bottom: 3px;
        }
        .sig-block {
          display: flex;
          justify-content: space-between;
          margin-top: 30px;
          padding: 0 20px;
        }
        .sig-col {
          text-align: center;
          width: 42%;
        }
        .sig-role {
          font-size: 11px;
          color: #64748b;
          margin-bottom: 50px;
        }
        .sig-name {
          font-size: 12px;
          font-weight: 800;
          color: #0f172a;
          border-top: 1px solid #94a3b8;
          padding-top: 4px;
        }
        .sig-sub {
          font-size: 10px;
          color: #64748b;
        }
        @media print {
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .no-print { display: none; }
        }
      </style>
    </head>
    <body>
      <div class="report-header">
        <div>
          <div class="brand-title">Persyarikatan Muhammadiyah</div>
          <div class="sub-brand">Majelis Pendayagunaan Wakaf & Badan Pembina Harian (BPH)</div>
          <div class="bwi-info">Terakreditasi Badan Wakaf Indonesia (BWI) No. BWI-REG-3.3.00001/NAZ-MHD</div>
        </div>
        <div class="meta-box">
          <div class="doc-badge">LAPORAN RESMI DONATUR & WAKIF</div>
          <div>No. Dokumen: <strong>LAP-WKF/MUH/${new Date().getFullYear()}/AUDIT-Q4</strong></div>
          <div>Tanggal Rilis: ${dateStr}</div>
        </div>
      </div>

      <div class="headline-section">
        <div class="headline-title">Laporan Akuntabilitas & Transparansi Dampak Wakaf Produktif</div>
        <div class="headline-desc">
          Dokumen resmi penyaluran imbal hasil dan surplus manfaat aset wakaf produktif (RS PKU, Universitas, Surya Mart, Menara Dakwah) langsung kepada mustahik dan mauquf 'alaih sesuai amanah ikrar wakaf.
        </div>

        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Penerima Manfaat</div>
            <div class="kpi-val">${totalBeneficiaries.toLocaleString('id-ID')}</div>
            <div class="kpi-sub">Pasien Dhuafa & Santri</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Surplus Net Yield / Th</div>
            <div class="kpi-val">Rp ${(totalYield / 1000000000).toFixed(1)} M</div>
            <div class="kpi-sub">Disalurkan 100% Hak Umat</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Valuasi Portofolio</div>
            <div class="kpi-val">Rp ${(totalValuation / 1000000000000).toFixed(2)} T</div>
            <div class="kpi-sub">Tersebar di 38 PWM</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Rerata Imbal Hasil</div>
            <div class="kpi-val" style="color:#d97706;">${avgYieldPercentage}%</div>
            <div class="kpi-sub">Audit WTP & Syariah</div>
          </div>
        </div>
      </div>

      <div class="section-title">Rekapitulasi Portofolio Aset Wakaf Produktif & Realisasi Surplus Manfaat</div>
      <table>
        <thead>
          <tr>
            <th style="width: 4%;">No</th>
            <th style="width: 25%;">Nama Aset Wakaf</th>
            <th style="width: 17%;">Sektor / Kategori</th>
            <th style="width: 13%; text-align: right;">Valuasi Wajar</th>
            <th style="width: 14%; text-align: right;">Surplus Net Yield</th>
            <th style="width: 8%; text-align: center;">Yield %</th>
            <th style="width: 10%; text-align: right;">Penerima</th>
            <th style="width: 9%;">Validasi</th>
          </tr>
        </thead>
        <tbody>
          ${assetRows}
        </tbody>
      </table>

      <div class="blockchain-seal">
        <div class="seal-title">BUKTI INTEGRITAS BLOCKCHAIN (SHARIA IMMUTABLE LEDGER):</div>
        <div>Konsorsium M-Chain Nodes : 38 Pimpinan Wilayah Muhammadiyah (PWM) Se-Indonesia</div>
        <div>Merkle Root Terkunci    : 0x91823746a5b4c3d2e1f0a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4e3f2a1b0c9d8</div>
        <div>Standar Kepatuhan Syariah: Fatwa DSN-MUI & Putusan Tarjih PP Muhammadiyah tentang Wakaf Produktif</div>
      </div>

      <div class="sig-block">
        <div class="sig-col">
          <div class="sig-role">Yogyakarta, ${dateStr}<br/>Dewan Pengawas Syariah (DPS) Lazismu & MPW,</div>
          <div class="sig-name">Prof. Dr. H. Dadang Kahmad, M.Si.</div>
          <div class="sig-sub">Ketua Dewan Pengawas Syariah</div>
        </div>
        <div class="sig-col">
          <div class="sig-role">Pimpinan Pusat Muhammadiyah<br/>Majelis Pendayagunaan Wakaf,</div>
          <div class="sig-name">Dr. H. Amirsyah Tambunan, M.A.</div>
          <div class="sig-sub">Ketua Majelis Pendayagunaan Wakaf</div>
        </div>
      </div>
    </body>
    </html>
  `;

  // Use a hidden iframe to trigger the native browser print/PDF dialogue
  // without triggering popup blockers or window.open errors
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(htmlContent);
  doc.close();

  // Allow styles to render then print
  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => {
      document.body.removeChild(iframe);
    }, 1500);
  }, 400);
}
