import type {
  DistributionDay,
  ProductItem,
  Pledge,
  ProductSummary,
  VolunteerRegistryEntry,
} from '../types/index.ts';

/**
 * Calculates per-product summary (promised, remaining, percentage) for a given distribution
 */
export function calculateProductSummaries(
  products: ProductItem[],
  pledges: Pledge[],
  distributionId: DistributionDay
): ProductSummary[] {
  const currentPledges = pledges.filter((p) => p.distributionId === distributionId);

  // Map to store accumulated quantity for known and custom products
  const quantityMap = new Map<string, number>();

  for (const pledge of currentPledges) {
    for (const item of pledge.items) {
      const current = quantityMap.get(item.productId) || 0;
      quantityMap.set(item.productId, current + (Number(item.quantity) || 0));
    }
  }

  // 1. Summaries for configured products
  const summaries: ProductSummary[] = products.map((prod) => {
    const totalPromised = quantityMap.get(prod.id) || 0;
    const target = prod.targetQuantity;
    const remaining = Math.max(0, target - totalPromised);
    const percent = target > 0 ? Math.min(100, Math.round((totalPromised / target) * 100)) : 100;

    return {
      product: prod,
      totalPromised,
      target,
      remaining,
      percent,
      isCompleted: totalPromised >= target && target > 0,
    };
  });

  // 2. Add any custom products added by volunteers that are not in the main catalog
  for (const pledge of currentPledges) {
    for (const item of pledge.items) {
      if (item.isCustom && !products.some((p) => p.id === item.productId)) {
        // Only add once
        if (!summaries.some((s) => s.product.id === item.productId)) {
          const totalPromised = quantityMap.get(item.productId) || 0;
          summaries.push({
            product: {
              id: item.productId,
              name: item.productName,
              category: 'other',
              targetQuantity: 0,
              unit: item.unit || 'pz',
              isCustom: true,
            },
            totalPromised,
            target: 0,
            remaining: 0,
            percent: 100,
            isCompleted: true,
          });
        }
      }
    }
  }

  return summaries;
}

/**
 * Generates brief, positive, encouraging, and discreet smart suggestions
 * based on what is lacking or already well-covered.
 */
export function generateSmartAdvice(summaries: ProductSummary[]): {
  badge: string;
  message: string;
  priorityProducts: string[];
} {
  const essentials = summaries.filter((s) => s.product.category === 'essential');
  const others = summaries.filter((s) => s.product.category === 'other' && s.target > 0);

  // Check essentials first (Pane, Affettati, Formaggio)
  const incompleteEssentials = essentials.filter((s) => s.remaining > 0);

  if (incompleteEssentials.length === 0) {
    const incompleteOthers = others.filter((s) => s.remaining > 0);
    if (incompleteOthers.length === 0) {
      return {
        badge: 'Obiettivi base raggiunti! 🌟',
        message: 'Tutti i prodotti principali sono coperti! Ogni contributo extra (frutta, bevande calde o snack) è comunque una benedizione.',
        priorityProducts: [],
      };
    }
    const needed = incompleteOthers.slice(0, 2).map((s) => s.product.name);
    return {
      badge: 'Basi coperte, completiamo il resto 🤲',
      message: `Pane, formaggio e affettati sono coperti! Servirebbero ancora: ${needed.join(', ')}.`,
      priorityProducts: needed,
    };
  }

  // Find the essential with highest deficit percentage
  const mostUrgent = [...incompleteEssentials].sort((a, b) => {
    const ratioA = a.totalPromised / (a.target || 1);
    const ratioB = b.totalPromised / (b.target || 1);
    return ratioA - ratioB;
  })[0];

  const neededNames = incompleteEssentials.map((s) => `${s.product.name} (mancano ${s.remaining})`);

  return {
    badge: 'Priorità della settimana 🍞',
    message: `Ci farebbe comodo supporto su: ${neededNames.slice(0, 2).join(' e ')}. Ricorda: anche una singola confezione fa la differenza!`,
    priorityProducts: incompleteEssentials.map((s) => s.product.name),
  };
}

/**
 * Normalizes string for easy searching (case-insensitive, accents removed)
 */
export function normalizeSearch(str: string): string {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Safely autocompletes volunteer names from private registry
 * Returns formatted display name: "Zakariya K." or "Amina B."
 * NEVER leaks phone numbers or private notes to public caller
 */
export function searchVolunteerSuggestions(
  query: string,
  registry: VolunteerRegistryEntry[]
): { id: string; displayName: string }[] {
  const normalizedQuery = normalizeSearch(query);
  if (!normalizedQuery || normalizedQuery.length < 1) {
    return [];
  }

  const results: { id: string; displayName: string }[] = [];

  for (const entry of registry) {
    const fullName = `${entry.firstName} ${entry.lastName}`;
    const initialFormat = `${entry.firstName} ${entry.lastName ? entry.lastName.charAt(0).toUpperCase() + '.' : ''}`.trim();
    
    const normFirst = normalizeSearch(entry.firstName);
    const normLast = normalizeSearch(entry.lastName);
    const normFull = normalizeSearch(fullName);

    if (
      normFirst.startsWith(normalizedQuery) ||
      normLast.startsWith(normalizedQuery) ||
      normFull.includes(normalizedQuery)
    ) {
      results.push({
        id: entry.id,
        displayName: initialFormat,
      });
    }

    if (results.length >= 8) break;
  }

  return results;
}

/**
 * Generates WhatsApp pre-filled message URL
 */
export function buildWhatsAppUrl(
  phone: string,
  distributionTitle: string,
  volunteerName?: string
): string {
  const cleanPhone = phone.replace(/[^0-9]/g, '');
  const greeting = volunteerName ? `Salam! Sono ${volunteerName}.` : 'Salam Team Sadaqa!';
  const message = `${greeting} Vi contatto per informazioni sulla ${distributionTitle} di Milano.`;
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

/**
 * Automatically determines the active distribution and target date without manual switches:
 * - Sunday, Monday, Tuesday, or Wednesday before 19:30 => Mercoledì (San Babila)
 * - Wednesday after 19:30, Thursday, or Friday before 19:30 => Venerdì (Centrale / Repubblica)
 * - Friday after 19:30, Saturday => next week's Mercoledì
 */
export function getAutoDistribution(now: Date = new Date()): {
  day: DistributionDay;
  dayName: 'Mercoledì' | 'Venerdì';
  destination: string;
  targetDate: Date;
  formattedDate: string;
  isToday: boolean;
} {
  const currentDayOfWeek = now.getDay(); // 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat
  const currentHour = now.getHours();
  const currentMinute = now.getMinutes();
  const isPastDeparture = currentHour > 19 || (currentHour === 19 && currentMinute >= 30);

  let targetDayOfWeek: number;
  let day: DistributionDay;
  let dayName: 'Mercoledì' | 'Venerdì';
  let destination: string;

  if (currentDayOfWeek === 0 || currentDayOfWeek === 1 || currentDayOfWeek === 2) {
    targetDayOfWeek = 3;
    day = 'wednesday';
    dayName = 'Mercoledì';
    destination = 'San Babila';
  } else if (currentDayOfWeek === 3) {
    if (!isPastDeparture) {
      targetDayOfWeek = 3;
      day = 'wednesday';
      dayName = 'Mercoledì';
      destination = 'San Babila';
    } else {
      targetDayOfWeek = 5;
      day = 'friday';
      dayName = 'Venerdì';
      destination = 'Centrale / Repubblica';
    }
  } else if (currentDayOfWeek === 4) {
    targetDayOfWeek = 5;
    day = 'friday';
    dayName = 'Venerdì';
    destination = 'Centrale / Repubblica';
  } else if (currentDayOfWeek === 5) {
    if (!isPastDeparture) {
      targetDayOfWeek = 5;
      day = 'friday';
      dayName = 'Venerdì';
      destination = 'Centrale / Repubblica';
    } else {
      targetDayOfWeek = 3;
      day = 'wednesday';
      dayName = 'Mercoledì';
      destination = 'San Babila';
    }
  } else {
    // Saturday
    targetDayOfWeek = 3;
    day = 'wednesday';
    dayName = 'Mercoledì';
    destination = 'San Babila';
  }

  const targetDate = new Date(now);
  let daysUntilTarget = (targetDayOfWeek - currentDayOfWeek + 7) % 7;
  if (daysUntilTarget === 0 && isPastDeparture) {
    daysUntilTarget = 7;
  }
  targetDate.setDate(now.getDate() + daysUntilTarget);

  const rawFormatted = targetDate.toLocaleDateString('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const formattedDate = rawFormatted.charAt(0).toUpperCase() + rawFormatted.slice(1);
  const isToday = now.toDateString() === targetDate.toDateString();

  return {
    day,
    dayName,
    destination,
    targetDate,
    formattedDate,
    isToday,
  };
}

/**
 * Computes clean 1-2 character initials for a volunteer avatar
 */
export function getVolunteerInitials(name: string, isAnonymous: boolean): string {
  if (isAnonymous) return 'VA';
  const cleaned = (name || '').replace(/[^a-zA-ZÀ-ÿ\s]/g, '').trim();
  if (!cleaned) return 'V';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Deterministic warm light-mode avatar palette (emerald, gold, sand, sage, warm stone)
 */
export function getVolunteerAvatarTone(seed: string, isAnonymous: boolean): {
  bg: string;
  text: string;
  ring: string;
} {
  if (isAnonymous) {
    return {
      bg: 'bg-[#F0ECE3]',
      text: 'text-stone-600',
      ring: 'ring-white',
    };
  }
  const tones = [
    { bg: 'bg-[#E5F2EA]', text: 'text-[#14532D]', ring: 'ring-white' },
    { bg: 'bg-[#FAF0D4]', text: 'text-[#8C6914]', ring: 'ring-white' },
    { bg: 'bg-[#EAE6DC]', text: 'text-[#3D352A]', ring: 'ring-white' },
    { bg: 'bg-[#DCECE3]', text: 'text-[#0F3F22]', ring: 'ring-white' },
    { bg: 'bg-[#F5E6C4]', text: 'text-[#73530D]', ring: 'ring-white' },
  ];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) % tones.length;
  }
  return tones[Math.abs(hash) % tones.length];
}

/**
 * Computes overall essentials coverage and dynamic Tablo-style CTA subtext
 */
export function getEssentialsOverview(summaries: ProductSummary[]): {
  promised: number;
  target: number;
  remaining: number;
  percent: number;
  allCovered: boolean;
  ctaSubtext: string;
} {
  const essentials = summaries.filter((s) => s.product.category === 'essential');
  const target = essentials.reduce((acc, s) => acc + s.target, 0);
  const cappedPromised = essentials.reduce((acc, s) => acc + Math.min(s.totalPromised, s.target), 0);
  const rawPromised = essentials.reduce((acc, s) => acc + s.totalPromised, 0);
  const remaining = essentials.reduce((acc, s) => acc + s.remaining, 0);
  const percent = target > 0 ? Math.min(100, Math.round((cappedPromised / target) * 100)) : 100;
  const allCovered = remaining === 0 && target > 0;

  let ctaSubtext: string;
  if (allCovered) {
    ctaSubtext = 'Essenziali coperti · Porta extra';
  } else if (remaining === 1) {
    ctaSubtext = 'Manca 1 essenziale';
  } else {
    ctaSubtext = `Mancano ${remaining} essenziali`;
  }

  return {
    promised: rawPromised,
    target,
    remaining,
    percent,
    allCovered,
    ctaSubtext,
  };
}

