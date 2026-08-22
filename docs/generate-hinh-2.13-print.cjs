const fs = require("fs");
const path = require("path");

const projectRoot = path.resolve(__dirname, "..");
const inputPath = path.join(projectRoot, "hinh-2.13-sequence-bqdp-ksdk.svg");
const outputDirectory = path.join(projectRoot, "output", "imagegen");
const outputPath = path.join(
  outputDirectory,
  "hinh-2-13-bqdp-ksdk-chu-to-ro.svg"
);

let svg = fs.readFileSync(inputPath, "utf8");

const replacements = [
  [
    '<svg xmlns="http://www.w3.org/2000/svg"',
    '<svg xmlns="http://www.w3.org/2000/svg" text-rendering="geometricPrecision" shape-rendering="geometricPrecision"'
  ],
  [
    'text { font-family: Arial, "Segoe UI", sans-serif; }',
    'text { font-family: Arial, "Segoe UI", sans-serif; }'
  ],
  [
    '.title { font-size: 27px; font-weight: 700; fill: #111; }',
    '.title { font-family: Arial, "Segoe UI", sans-serif; font-size: 31px; font-weight: 700; fill: #050505; }'
  ],
  [
    '.subtitle { font-size: 14px; font-style: italic; fill: #555; }',
    '.subtitle { font-size: 16px; font-weight: 600; font-style: italic; fill: #333; }'
  ],
  [
    '.participant-name { font-size: 16px; font-weight: 400; fill: #111; }',
    '.participant-name { font-size: 18px; font-weight: 700; fill: #050505; }'
  ],
  [
    '.lifeline { stroke: #111; stroke-width: 1.5; stroke-dasharray: 5 5; }',
    '.lifeline { stroke: #050505; stroke-width: 2; stroke-dasharray: 6 5; }'
  ],
  [
    '.message { fill: none; stroke: #111; stroke-width: 1.7; marker-end: url(#arrow); }',
    '.message { fill: none; stroke: #050505; stroke-width: 2.2; marker-end: url(#arrow); }'
  ],
  [
    '.self-message { fill: none; stroke: #111; stroke-width: 1.7; marker-end: url(#arrow); }',
    '.self-message { fill: none; stroke: #050505; stroke-width: 2.2; marker-end: url(#arrow); }'
  ],
  [
    '.message-label { font-size: 15px; font-weight: 400; fill: #111; }',
    '.message-label { font-size: 17px; font-weight: 600; letter-spacing: -0.1px; fill: #050505; }'
  ],
  [
    '.group-title { font-size: 15px; font-weight: 400; }',
    '.group-title { font-size: 18px; font-weight: 700; }'
  ],
  [
    '.footer { font-size: 13px; font-style: italic; fill: #555; }',
    '.footer { font-size: 15px; font-weight: 600; font-style: italic; fill: #333; }'
  ],
  ['dy="16"', 'dy="18"']
];

for (const [from, to] of replacements) {
  if (!svg.includes(from)) {
    throw new Error(`Không tìm thấy mẫu cần thay thế: ${from}`);
  }
  svg = svg.split(from).join(to);
}

// Nới rộng các thẻ tiêu đề nhóm để chữ lớn vẫn nằm trọn trong khung.
svg = svg.replace(
  /<path d="M55 (\d+(?:\.\d+)?) H(\d+(?:\.\d+)?) V(\d+(?:\.\d+)?) L(\d+(?:\.\d+)?) (\d+(?:\.\d+)?) H55 Z" fill="([^"]+)" stroke="([^"]+)" stroke-width="1\.8"\/>/g,
  (match, top, right, verticalY, diagonalX, bottomY, fill, stroke) => {
    const widenedRight = 55 + (Number(right) - 55) * 1.2;
    const widenedDiagonal = widenedRight - 17;
    return `<path d="M55 ${top} H${widenedRight} V${verticalY} L${widenedDiagonal} ${bottomY} H55 Z" fill="${fill}" stroke="${stroke}" stroke-width="1.8"/>`;
  }
);

// Đưa riêng thẻ tiêu đề nhóm lên trên các đường lifeline để đường dọc không đè chữ.
const groupTabs = [];
svg = svg.replace(
  /(<path d="M55 [^\n]+\/>\n<text x="69"[^\n]+class="group-title"[^\n]+<\/text>)\n/g,
  (match, tab) => {
    groupTabs.push(tab);
    return "";
  }
);

if (groupTabs.length !== 4) {
  throw new Error(`Số thẻ tiêu đề nhóm không đúng: ${groupTabs.length}`);
}

svg = svg.replace(
  /((?:<line class="lifeline"[^\n]+\/>\n)+)/,
  `$1${groupTabs.join("\n")}\n`
);

fs.mkdirSync(outputDirectory, { recursive: true });
fs.writeFileSync(outputPath, svg, "utf8");
process.stdout.write(`${outputPath}\n`);
