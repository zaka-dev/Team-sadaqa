import {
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
