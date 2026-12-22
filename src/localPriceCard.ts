type CardContent = { title: string; badge: string; badgeColor: string; price: string; unit: string; lines: string[]; footer: string };

/** Desenha o cartao de compartilhamento (1080x1080). */
export async function drawLocalPriceCard(content: CardContent): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1080;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas indisponivel.");
  await document.fonts?.ready;
  const font = (size: number, weight = 700) => `${weight} ${size}px ${getComputedStyle(document.body).fontFamily}`;

  context.fillStyle = "#0d0f0d";
  context.fillRect(0, 0, 1080, 1080);
  context.fillStyle = content.badgeColor;
  context.fillRect(0, 0, 1080, 16);
  context.textBaseline = "top";

  const write = (text: string, y: number, size: number, color: string, weight = 700) => {
    context.fillStyle = color;
    let fitted = size;
    do {
      context.font = font(fitted, weight);
      fitted -= 2;
    } while (context.measureText(text).width > 920 && fitted > 20);
    context.fillText(text, 80, y);
  };
  write("duAGRO · Termômetro do Preço Local", 84, 34, "#c3c8c1", 500);
  write(content.title, 170, 68, "#e2e3df", 800);
  write(content.badge, 275, 50, content.badgeColor, 800);
  write(content.price, 395, 150, "#e2e3df", 800);
  write(content.unit, 560, 36, "#c3c8c1", 500);
  content.lines.forEach((line, index) => write(line, 670 + index * 66, 40, "#e2e3df", 500));
  write(content.footer, 960, 28, "#9ea39d", 500);

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Falha ao gerar a imagem."))), "image/png"),
  );
}
