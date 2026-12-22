import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Eye,
  EyeOff,
  Image as ImageIcon,
  RotateCcw,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import {
  BirthdayArtConfig,
  CATEGORIES,
  STAFF_BIRTHDAY_GROUP,
} from '../types/academy';
import { MONTH_NAMES_PT } from '../utils/category';
import { BirthdayEntry } from '../utils/templates';

interface BirthdayArtGeneratorProps {
  birthdays: BirthdayEntry[];
  monthIndex: number;
  config: BirthdayArtConfig;
  readOnly: boolean;
  onUpdateConfig: (patch: Partial<BirthdayArtConfig>) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface GroupedBirthdays {
  useCategoryHeaders: boolean;
  groups: { category: string; entries: BirthdayEntry[] }[];
}

function groupBirthdaysByCategory(birthdays: BirthdayEntry[]): GroupedBirthdays {
  const knownGroups: string[] = [...CATEGORIES, 'Turma Mista', STAFF_BIRTHDAY_GROUP];
  const allHaveGroup = birthdays.every(
    (b) => b.categoryLabel && knownGroups.includes(b.categoryLabel),
  );

  if (!allHaveGroup) {
    return {
      useCategoryHeaders: false,
      groups: birthdays.length > 0 ? [{ category: 'Geral', entries: birthdays }] : [],
    };
  }

  const groups: { category: string; entries: BirthdayEntry[] }[] = [];
  for (const grp of knownGroups) {
    const items = birthdays.filter((b) => b.categoryLabel === grp);
    if (items.length > 0) {
      groups.push({ category: grp, entries: items });
    }
  }

  return {
    useCategoryHeaders: true,
    groups,
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawMalteseCross(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
) {
  const inner = radius * 0.19;
  const flare = radius * 0.52;
  const notch = radius * 0.7;
  const outer = radius;

  ctx.save();
  ctx.translate(cx, cy);

  ctx.beginPath();
  // Braço superior
  ctx.moveTo(-inner, -inner);
  ctx.lineTo(-flare, -outer);
  ctx.lineTo(0, -notch);
  ctx.lineTo(flare, -outer);
  ctx.lineTo(inner, -inner);
  // Braço direito
  ctx.lineTo(outer, -flare);
  ctx.lineTo(notch, 0);
  ctx.lineTo(outer, flare);
  ctx.lineTo(inner, inner);
  // Braço inferior
  ctx.lineTo(flare, outer);
  ctx.lineTo(0, notch);
  ctx.lineTo(-flare, outer);
  ctx.lineTo(-inner, inner);
  // Braço esquerdo
  ctx.lineTo(-outer, flare);
  ctx.lineTo(-notch, 0);
  ctx.lineTo(-outer, -flare);
  ctx.closePath();

  // Contorno branco fino externo (desenhado antes do preenchimento para manter as pontas e o centro nítidos)
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 2;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2.5, radius * 0.16);
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Preenchimento vermelho institucional sobre o interior do contorno
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#dc2626';
  ctx.fill();

  ctx.restore();
}

function drawDefaultOfficialTemplate(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  monthNameUpper: string,
  monthY: number,
  showMonthName: boolean,
) {
  // Fundo grafite escuro institucional
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, '#0F172A');
  bgGrad.addColorStop(0.5, '#0b0f19');
  bgGrad.addColorStop(1, '#070a12');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Faixa diagonal sutil alusiva ao manto cruzmaltino
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-120, height * 0.24);
  ctx.lineTo(width + 120, height * 0.72);
  ctx.lineTo(width + 120, height * 0.86);
  ctx.lineTo(-120, height * 0.38);
  ctx.closePath();
  ctx.fillStyle = 'rgba(185, 28, 28, 0.10)';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-120, height * 0.232);
  ctx.lineTo(width + 120, height * 0.712);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // Moldura dupla discreta em dourado/grafite
  ctx.save();
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.28)';
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, width - 56, height - 56);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  ctx.strokeRect(38, 38, width - 76, height - 76);
  ctx.restore();

  // Cruz de Malta vermelha com contorno branco fino ao lado de VASCO ACADEMY BANGU
  ctx.save();
  const cx = width / 2;
  const brandTitle = 'VASCO ACADEMY BANGU';
  ctx.font = '700 26px "Oswald", "Inter", sans-serif';
  const titleWidth = ctx.measureText(brandTitle).width;
  const crossRadius = 21;
  const lockupGap = 14;
  const totalLockupWidth = crossRadius * 2 + lockupGap + titleWidth;
  const lockupStartX = cx - totalLockupWidth / 2;
  const brandY = 94;

  drawMalteseCross(ctx, lockupStartX + crossRadius, brandY, crossRadius);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#facc15';
  ctx.fillText(brandTitle, lockupStartX + crossRadius * 2 + lockupGap, brandY + 1);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 54px "Oswald", "Inter", sans-serif';
  ctx.fillText('ANIVERSARIANTES DO MÊS', cx, 162);
  ctx.restore();

  // Faixa vermelha institucional do mês (apenas quando visível)
  if (showMonthName) {
    ctx.save();
    const ribbonW = Math.min(540, width * 0.56);
    const ribbonH = 66;
    const ribbonX = (width - ribbonW) / 2;
    const ribbonY = monthY - ribbonH / 2;

    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    drawRoundedRect(ctx, ribbonX, ribbonY, ribbonW, ribbonH, 8);
    ctx.fillStyle = '#C8102E';
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 38px "Oswald", "Inter", sans-serif';
    ctx.fillText(monthNameUpper, width / 2, monthY + 1);
    ctx.restore();
  }

  // Rodapé discreto institucional
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
  ctx.font = '600 18px "Inter", sans-serif';
  ctx.fillText('VASCO ACADEMY BANGU  ·  PARABÉNS AOS ANIVERSARIANTES', width / 2, height - 62);
  ctx.restore();
}

function drawCustomMonthLabel(
  ctx: CanvasRenderingContext2D,
  width: number,
  monthNameUpper: string,
  monthY: number,
) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#facc15';
  ctx.font = '700 44px "Oswald", "Inter", sans-serif';
  ctx.fillText(monthNameUpper, width / 2, monthY);
  ctx.restore();
}

function fitTextWithEllipsis(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let truncated = text;
  while (truncated.length > 3 && ctx.measureText(`${truncated}…`).width > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return `${truncated.trimEnd()}…`;
}

function drawBirthdayPoster(
  canvas: HTMLCanvasElement,
  birthdays: BirthdayEntry[],
  monthIndex: number,
  config: BirthdayArtConfig,
  bgImage: HTMLImageElement | null,
) {
  const targetWidth = 1080;
  let targetHeight = 1350;

  if (bgImage && bgImage.naturalWidth > 0 && bgImage.naturalHeight > 0) {
    const ratio = bgImage.naturalHeight / bgImage.naturalWidth;
    targetHeight = Math.max(600, Math.min(2200, Math.round(targetWidth * ratio)));
  }

  if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
    canvas.width = targetWidth;
    canvas.height = targetHeight;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, targetWidth, targetHeight);

  const monthNameUpper = (MONTH_NAMES_PT[monthIndex] ?? '').toUpperCase();
  const monthNum = String(monthIndex + 1).padStart(2, '0');
  const monthY = (config.monthYPercent / 100) * targetHeight;
  const namesStartY = (config.namesYPercent / 100) * targetHeight;
  const showMonthName = config.showMonthName !== false;

  if (bgImage && bgImage.naturalWidth > 0) {
    ctx.drawImage(bgImage, 0, 0, targetWidth, targetHeight);
    if (showMonthName) {
      drawCustomMonthLabel(ctx, targetWidth, monthNameUpper, monthY);
    }
  } else {
    drawDefaultOfficialTemplate(
      ctx,
      targetWidth,
      targetHeight,
      monthNameUpper,
      monthY,
      showMonthName,
    );
  }

  if (birthdays.length === 0) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = 'rgba(241, 245, 249, 0.8)';
    ctx.font = '600 28px "Inter", sans-serif';
    ctx.fillText(
      `Nenhum aniversariante ativo em ${MONTH_NAMES_PT[monthIndex]}.`,
      targetWidth / 2,
      Math.max(namesStartY + 80, targetHeight * 0.52),
    );
    ctx.restore();
    return;
  }

  const grouped = groupBirthdaysByCategory(birthdays);
  const bottomMargin = bgImage ? 48 : 96;
  const availableHeight = Math.max(220, targetHeight - namesStartY - bottomMargin);

  // Calcula altura estimada em 1 coluna para decidir se divide em 2 colunas automaticamente
  const estimateGroupBlockHeight = (
    groups: GroupedBirthdays['groups'],
    fs: number,
    withHeaders: boolean,
  ) => {
    const lineH = fs * 1.48;
    const headerH = fs * 1.45;
    const groupGap = fs * 0.55;
    let total = 0;
    groups.forEach((g, idx) => {
      if (withHeaders) total += headerH;
      total += g.entries.length * lineH;
      if (idx < groups.length - 1) total += groupGap;
    });
    return total;
  };

  let fontSize = config.fontSize;
  const singleColHeight = estimateGroupBlockHeight(
    grouped.groups,
    fontSize,
    grouped.useCategoryHeaders,
  );
  const useTwoColumns = singleColHeight > availableHeight && birthdays.length >= 4;

  // Divide grupos (ou lista plana) de forma balanceada em 2 colunas se necessário
  type ColumnBlock = { category: string; entries: BirthdayEntry[] }[];
  let columns: ColumnBlock[] = [grouped.groups];

  if (useTwoColumns) {
    if (grouped.useCategoryHeaders && grouped.groups.length > 1) {
      const col1: ColumnBlock = [];
      const col2: ColumnBlock = [];
      let count1 = 0;
      let count2 = 0;
      for (const g of grouped.groups) {
        const weight = g.entries.length + 1.5;
        if (count1 <= count2) {
          col1.push(g);
          count1 += weight;
        } else {
          col2.push(g);
          count2 += weight;
        }
      }
      columns = [col1, col2];
    } else {
      // Lista única longa: divide ao meio
      const all = grouped.groups.flatMap((g) => g.entries);
      const mid = Math.ceil(all.length / 2);
      const headerLabel = grouped.useCategoryHeaders ? grouped.groups[0].category : 'Geral';
      columns = [
        [{ category: headerLabel, entries: all.slice(0, mid) }],
        [{ category: headerLabel, entries: all.slice(mid) }],
      ];
    }

    // Se mesmo em 2 colunas ainda ultrapassar a altura disponível, reduz suavemente a escala da fonte
    const maxColHeight = Math.max(
      estimateGroupBlockHeight(columns[0], fontSize, grouped.useCategoryHeaders),
      estimateGroupBlockHeight(columns[1], fontSize, grouped.useCategoryHeaders),
    );
    if (maxColHeight > availableHeight) {
      const shrinkRatio = availableHeight / maxColHeight;
      fontSize = Math.max(15, Math.floor(fontSize * shrinkRatio));
    }
  } else if (singleColHeight > availableHeight) {
    const shrinkRatio = availableHeight / singleColHeight;
    fontSize = Math.max(16, Math.floor(fontSize * shrinkRatio));
  }

  const lineHeight = Math.round(fontSize * 1.48);
  const headerHeight = Math.round(fontSize * 1.45);
  const groupGap = Math.round(fontSize * 0.55);

  const horizontalMargin = 84;
  const columnGap = 48;
  const colWidth =
    columns.length === 2
      ? (targetWidth - horizontalMargin * 2 - columnGap) / 2
      : Math.min(780, targetWidth - horizontalMargin * 2);

  columns.forEach((colGroups, colIdx) => {
    const colX =
      columns.length === 2
        ? horizontalMargin + colIdx * (colWidth + columnGap)
        : (targetWidth - colWidth) / 2;

    let cursorY = namesStartY;

    colGroups.forEach((group, gIdx) => {
      if (grouped.useCategoryHeaders && group.category !== 'Geral') {
        ctx.save();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 2;

        // Marcador vermelho discreto antes da categoria
        const badgeBarW = 6;
        const badgeBarH = Math.round(fontSize * 0.9);
        ctx.fillStyle = '#C8102E';
        ctx.fillRect(colX, cursorY + Math.round(fontSize * 0.15), badgeBarW, badgeBarH);

        ctx.fillStyle = '#facc15';
        ctx.font = `700 ${Math.round(fontSize * 0.95)}px "Oswald", "Inter", sans-serif`;
        ctx.fillText(
          group.category.toUpperCase(),
          colX + 16,
          cursorY + Math.round(fontSize * 0.98),
        );

        // Linha sutil dourada abaixo do título da categoria
        ctx.shadowColor = 'transparent';
        ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
        ctx.fillRect(colX, cursorY + headerHeight - 8, colWidth, 1.5);
        ctx.restore();

        cursorY += headerHeight;
      }

      for (const entry of group.entries) {
        const dayStr = `${String(entry.day).padStart(2, '0')}/${monthNum}`;
        const displayName =
          entry.isStaff && !grouped.useCategoryHeaders
            ? `PROF. ${entry.name}`
            : entry.name;
        const nameUpper = displayName.toUpperCase();

        ctx.save();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 2;

        // Data DD/MM em dourado
        ctx.font = `700 ${fontSize}px "Oswald", "Inter", sans-serif`;
        ctx.fillStyle = '#facc15';
        const dateY = cursorY + Math.round(fontSize * 0.96);
        ctx.fillText(dayStr, colX, dateY);

        const dateWidth = ctx.measureText(dayStr).width;
        const dashX = colX + dateWidth + 10;

        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.font = `600 ${fontSize}px "Inter", sans-serif`;
        ctx.fillText('—', dashX, dateY);

        const nameX = dashX + ctx.measureText('—').width + 10;
        const maxNameWidth = Math.max(80, colX + colWidth - nameX);

        ctx.fillStyle = '#ffffff';
        ctx.font = `600 ${Math.round(fontSize * 0.94)}px "Inter", sans-serif`;
        const fittedName = fitTextWithEllipsis(ctx, nameUpper, maxNameWidth);
        ctx.fillText(fittedName, nameX, dateY);
        ctx.restore();

        cursorY += lineHeight;
      }

      if (gIdx < colGroups.length - 1) {
        cursorY += groupGap;
      }
    });
  });
}

async function compressBackgroundImage(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Formato de imagem inválido ou corrompido.'));
    image.src = dataUrl;
  });

  const maxW = 1080;
  const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
  const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
  const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

  const offscreen = document.createElement('canvas');
  offscreen.width = targetW;
  offscreen.height = targetH;
  const ctx = offscreen.getContext('2d');
  if (!ctx) {
    throw new Error('Navegador sem suporte a processamento de imagem.');
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);

  // Tenta PNG se for PNG leve; caso contrário otimiza em JPEG 0.86 para caber no localStorage/Supabase
  if (file.type === 'image/png') {
    const pngUrl = offscreen.toDataURL('image/png');
    if (pngUrl.length <= 420_000) {
      return pngUrl;
    }
  }

  return offscreen.toDataURL('image/jpeg', 0.86);
}

export function BirthdayArtGenerator({
  birthdays,
  monthIndex,
  config,
  readOnly,
  onUpdateConfig,
  onNotify,
}: BirthdayArtGeneratorProps) {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);
  const [loadedBgImage, setLoadedBgImage] = useState<HTMLImageElement | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  // Carrega a imagem de fundo customizada quando salva no estado
  useEffect(() => {
    if (!config.backgroundDataUrl) {
      setLoadedBgImage(null);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled) {
        setLoadedBgImage(img);
      }
    };
    img.onerror = () => {
      if (!cancelled) {
        setLoadedBgImage(null);
      }
    };
    img.src = config.backgroundDataUrl;

    return () => {
      cancelled = true;
    };
  }, [config.backgroundDataUrl]);

  // Atualiza automaticamente a prévia quando os aniversariantes, mês ou ajustes mudarem
  useEffect(() => {
    let cancelled = false;

    async function render() {
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }
      if (cancelled || !previewCanvasRef.current) return;
      drawBirthdayPoster(
        previewCanvasRef.current,
        birthdays,
        monthIndex,
        config,
        loadedBgImage,
      );
    }

    void render();
    return () => {
      cancelled = true;
    };
  }, [birthdays, monthIndex, config, loadedBgImage]);

  const handleUploadBg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || readOnly) return;

    const allowedImageTypes = new Set(['image/png', 'image/jpeg', 'image/webp']);
    if (!allowedImageTypes.has(file.type)) {
      onNotify('error', 'Selecione uma imagem .PNG, .JPG ou .WEBP válida.');
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      onNotify('error', 'A imagem selecionada excede o limite de 15 MB.');
      return;
    }

    try {
      const compressedDataUrl = await compressBackgroundImage(file);
      onUpdateConfig({ backgroundDataUrl: compressedDataUrl });
      onNotify(
        'success',
        'Arte base atualizada e salva no painel para os próximos meses.',
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Erro ao processar a arte de fundo.',
      );
    }
  };

  const handleResetDefaultArt = () => {
    if (readOnly) return;
    onUpdateConfig({ backgroundDataUrl: null });
    onNotify('info', 'Arte base oficial da Vasco Academy Bangu restaurada.');
  };

  const handleDownloadPng = async () => {
    setIsExporting(true);
    try {
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }

      const exportCanvas = document.createElement('canvas');
      drawBirthdayPoster(
        exportCanvas,
        birthdays,
        monthIndex,
        config,
        loadedBgImage,
      );

      const monthSlug = (MONTH_NAMES_PT[monthIndex] ?? 'mes')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      const fileName = `aniversariantes-${monthSlug}-vasco-bangu.png`;

      const blob = await new Promise<Blob | null>((resolve) =>
        exportCanvas.toBlob((b) => resolve(b), 'image/png'),
      );

      const url = blob
        ? URL.createObjectURL(blob)
        : exportCanvas.toDataURL('image/png');

      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      if (blob) {
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }

      onNotify(
        'success',
        `Arte de ${MONTH_NAMES_PT[monthIndex]} baixada em alta resolução (.PNG).`,
      );
    } catch {
      onNotify('error', 'Não foi possível gerar o arquivo PNG da arte.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <section className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <div className="flex items-start gap-2.5">
          <ImageIcon className="mt-0.5 h-5 w-5 shrink-0 text-[#C8102E]" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Arte Automática de Aniversariantes
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Atualizada automaticamente com o mês e os alunos importados do NexoControl.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleDownloadPng()}
          disabled={isExporting}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#C8102E] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#A50D25] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5" />
          <span>{isExporting ? 'Gerando...' : 'Baixar Arte Pronta (.PNG)'}</span>
        </button>
      </div>

      <div className="flex-1 p-5 space-y-4">
        <div
          className={
            readOnly
              ? 'mx-auto max-w-md'
              : 'grid grid-cols-1 gap-5 sm:grid-cols-12 sm:items-start'
          }
        >
          {/* Prévia visual da arte */}
          <div className={readOnly ? '' : 'sm:col-span-7'}>
            <div className="overflow-hidden rounded-md border border-slate-200 bg-[#0b0f19] shadow-sm">
              <canvas
                ref={previewCanvasRef}
                aria-label={`Prévia da arte de aniversariantes de ${MONTH_NAMES_PT[monthIndex]}`}
                className="block h-auto w-full"
              />
            </div>
          </div>

          {/* Troca de arte base + ajustes finos (ocultos no Modo Coordenação) */}
          {!readOnly && (
          <div className="space-y-4 sm:col-span-5">
            <div className="rounded-md border border-slate-200 bg-slate-50/80 p-3.5 space-y-2.5">
              <div className="text-xs font-semibold text-slate-800">
                Arte Base Fixa
              </div>
              <p className="text-[11px] leading-relaxed text-slate-500">
                {config.backgroundDataUrl
                  ? 'Arte personalizada salva no painel. Ela permanece fixa nos próximos meses.'
                  : 'Usando o template oficial padrão. Você pode subir sua arte pronta (.PNG/.JPG) com escudos e cabeçalho.'}
              </p>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={readOnly}
                  onClick={() => bgFileInputRef.current?.click()}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5 text-slate-500" />
                  <span>Trocar Arte de Fundo (.PNG/.JPG)</span>
                </button>

                {config.backgroundDataUrl && (
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={handleResetDefaultArt}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-600 transition-colors hover:border-red-300 hover:text-[#C8102E] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Restaurar Arte Base Padrão</span>
                  </button>
                )}

                <input
                  ref={bgFileInputRef}
                  type="file"
                  disabled={readOnly}
                  accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                  onChange={(e) => void handleUploadBg(e)}
                  className="hidden"
                />
              </div>
            </div>

            {/* Sliders discretos de ajuste fino */}
            <div className="rounded-md border border-slate-200 bg-white p-3.5 space-y-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" />
                <span>Ajuste Fino & Exibição</span>
              </div>

              <button
                type="button"
                disabled={readOnly}
                aria-pressed={config.showMonthName !== false}
                onClick={() =>
                  onUpdateConfig({ showMonthName: !(config.showMonthName !== false) })
                }
                className={`inline-flex w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  config.showMonthName !== false
                    ? 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                    : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  {config.showMonthName !== false ? (
                    <Eye className="h-3.5 w-3.5 text-slate-600 shrink-0" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                  )}
                  <span>Exibir/Ocultar Mês na Arte</span>
                </span>
                <span className="text-[11px] font-semibold">
                  {config.showMonthName !== false ? 'Visível' : 'Oculto'}
                </span>
              </button>

              <div
                className={`space-y-1 ${
                  config.showMonthName === false ? 'opacity-50' : ''
                }`}
              >
                <div className="flex items-center justify-between text-[11px]">
                  <label htmlFor="art-month-y" className="font-medium text-slate-600">
                    Posição do Nome do Mês
                  </label>
                  <span className="tabular-nums font-semibold text-slate-800">
                    {config.monthYPercent}%
                  </span>
                </div>
                <input
                  id="art-month-y"
                  type="range"
                  min={5}
                  max={45}
                  step={1}
                  disabled={readOnly || config.showMonthName === false}
                  value={config.monthYPercent}
                  onChange={(e) =>
                    onUpdateConfig({ monthYPercent: Number(e.target.value) })
                  }
                  className="h-1.5 w-full cursor-pointer accent-[#C8102E] disabled:cursor-not-allowed disabled:opacity-50"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <label htmlFor="art-names-y" className="font-medium text-slate-600">
                    Posição Vertical dos Nomes
                  </label>
                  <span className="tabular-nums font-semibold text-slate-800">
                    {config.namesYPercent}%
                  </span>
                </div>
                <input
                  id="art-names-y"
                  type="range"
                  min={18}
                  max={75}
                  step={1}
                  disabled={readOnly}
                  value={config.namesYPercent}
                  onChange={(e) =>
                    onUpdateConfig({ namesYPercent: Number(e.target.value) })
                  }
                  className="h-1.5 w-full cursor-pointer accent-[#C8102E] disabled:cursor-not-allowed disabled:opacity-50"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <label htmlFor="art-font-size" className="font-medium text-slate-600">
                    Tamanho da Fonte
                  </label>
                  <span className="tabular-nums font-semibold text-slate-800">
                    {config.fontSize}px
                  </span>
                </div>
                <input
                  id="art-font-size"
                  type="range"
                  min={18}
                  max={44}
                  step={1}
                  disabled={readOnly}
                  value={config.fontSize}
                  onChange={(e) =>
                    onUpdateConfig({ fontSize: Number(e.target.value) })
                  }
                  className="h-1.5 w-full cursor-pointer accent-[#C8102E] disabled:cursor-not-allowed disabled:opacity-50"
                />
              </div>
            </div>
          </div>
          )}
        </div>
      </div>
    </section>
  );
}
