const getValidPrice = (item: any) => {
  const p1 = Number(item.numericPrice);
  if (!isNaN(p1) && p1 > 0) return p1;
  const p2 = parseFloat(String(item.price).replace(/[^0-9.]/g, ""));
  return isNaN(p2) ? 0 : p2;
};

export function sanitizeWhatsAppNumber(num?: string): string {
  if (num && num.trim()) {
    const clean = num.replace(/\D/g, '');
    if (clean.length >= 10) return clean;
  }
  return '919739391891';
}

export function createWhatsAppOrderUrl({
  orderId,
  verificationCode,
  orderType = 'retail',
  items,
  totalAmount,
  subtotal,
  discountAmount,
  deliveryFee,
  customerName,
  customerPhone,
  customerWhatsappPhone,
  customerHouseNo,
  customerStreet,
  customerAddress,
  customerCity,
  customerState,
  customerPincode,
  customerLandmark,
  customerAddressType,
  deliverySlot,
  deliveryInstructions,
  selectedArea,
  paymentMethod = 'Cash on Delivery / Direct UPI',
  whatsappNumber = '919739391891'
}: {
  orderId?: string;
  verificationCode?: string;
  orderType?: 'retail' | 'wholesale';
  items: Array<{ name: string; quantity: number; price: number | string; numericPrice?: number; selectedWeight?: string; selectedCut?: string }>;
  totalAmount: number;
  subtotal?: number;
  discountAmount?: number;
  deliveryFee?: number;
  customerName?: string;
  customerPhone?: string;
  customerWhatsappPhone?: string;
  customerHouseNo?: string;
  customerStreet?: string;
  customerAddress?: string;
  customerCity?: string;
  customerState?: string;
  customerPincode?: string;
  customerLandmark?: string;
  customerAddressType?: string;
  deliverySlot?: string;
  deliveryInstructions?: string;
  selectedArea?: string;
  priceVerified?: boolean;
  paymentMethod?: string;
  whatsappNumber?: string;
}) {
  const targetNumber = sanitizeWhatsAppNumber(whatsappNumber);
  const headerLabel = orderType === 'wholesale'
    ? '📦 *NEW WHOLESALE ORDER - WELCOME TO JIYOO*'
    : '🛒 *NEW RETAIL ORDER - WELCOME TO JIYOO*';

  const refId = orderId || `JY-${Math.floor(100000 + Math.random() * 900000)}`;
  const token = verificationCode || Math.random().toString(36).substring(2, 8).toUpperCase();

  let text = `${headerLabel}\n`;
  text += `🆔 *Order Reference:* \`\`\`${refId}\`\`\`\n`;
  text += `🔐 *Security Token:* \`\`\`${token}\`\`\`\n`;
  text += `────────────────────\n`;

  items.forEach((item, index) => {
    const itemPrice = getValidPrice(item);
    const weightInfo = item.selectedWeight ? ` (${item.selectedWeight})` : '';
    const cutInfo = item.selectedCut ? ` [Cut: ${item.selectedCut}]` : '';
    const lineTotal = itemPrice * item.quantity;
    text += `${index + 1}. *${item.name}*${weightInfo}${cutInfo}\n   Qty: ${item.quantity} × ₹${itemPrice} = *₹${lineTotal}*\n`;
  });

  text += `────────────────────\n`;
  const effectiveSubtotal = typeof subtotal === 'number' ? subtotal : totalAmount;
  text += `📦 *Subtotal:* ₹${effectiveSubtotal}\n`;
  if (typeof discountAmount === 'number' && discountAmount > 0) {
    text += `🏷️ *Discount:* -₹${discountAmount}\n`;
  }
  const feeText = typeof deliveryFee === 'number' && deliveryFee > 0 ? `₹${deliveryFee}` : 'Free';
  text += `🛵 *Delivery Fee:* ${feeText}\n`;
  text += `💰 *Order Total:* *₹${totalAmount}*\n`;
  text += `💳 *Payment Preference:* ${paymentMethod}\n`;
  text += `🚚 *Order Mode:* ${orderType === 'wholesale' ? 'Wholesale Express (B2B)' : 'Retail Express (Fresh Delivery)'}\n`;
  if (deliverySlot) {
    text += `⏰ *Preferred Delivery Slot:* ${deliverySlot}\n`;
  }
  text += `\n`;

  text += `👤 *Customer & Delivery Details:*\n`;
  const displayName = customerName && customerName.trim() ? customerName.trim() : 'Valued Customer';
  text += `• *Full Name:* ${displayName}\n`;
  text += `• *Mobile:* ${customerPhone || 'N/A'}\n`;
  if (customerWhatsappPhone && customerWhatsappPhone !== customerPhone) {
    text += `• *WhatsApp:* ${customerWhatsappPhone}\n`;
  }

  const areaLabel = selectedArea || (customerCity ? `${customerCity}` : 'Bangalore');
  text += `• *Area / Locality:* ${areaLabel}\n`;

  const structuredAddressParts = [customerHouseNo, customerStreet, customerCity, customerState].filter(Boolean);
  const fullAddress = customerAddress || (structuredAddressParts.length > 0 ? structuredAddressParts.join(', ') : 'Delivery address provided');
  text += `• *Address:* ${fullAddress}\n`;

  if (customerLandmark) {
    text += `• *Landmark:* ${customerLandmark}\n`;
  }
  if (customerAddressType) {
    text += `• *Address Type:* ${customerAddressType}\n`;
  }
  text += `• *PIN Code:* ${customerPincode || 'N/A'}\n`;
  if (deliveryInstructions) {
    text += `• *Instructions:* ${deliveryInstructions}\n`;
  }

  const customerNameUpper = displayName.toUpperCase();
  text += `\n────────────────────\n`;
  text += `THANK YOU FOR JOINING US, *${customerNameUpper}*\n`;
  text += `PLEASE VISIT AGAIN\n`;

  const encoded = encodeURIComponent(text);
  return `https://wa.me/${targetNumber}?text=${encoded}`;
}

export function normalizeCustomerWhatsAppNumber(phone?: string): string | null {
  if (!phone) return null;
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return null;
}

export function createCustomerOrderStatusWhatsAppUrl({
  customerPhone,
  customerName,
  orderId,
  status,
  totalAmount,
  deliverySlot,
  storeName = 'JIYOO',
}: {
  customerPhone?: string;
  customerName?: string;
  orderId: string;
  status: string;
  totalAmount?: number;
  deliverySlot?: string;
  storeName?: string;
}): string | null {
  const target = normalizeCustomerWhatsAppNumber(customerPhone);
  if (!target) return null;

  const cleanName = customerName && customerName.trim() ? customerName.trim() : 'Valued Customer';
  const s = String(status || 'pending').trim().toLowerCase();

  const statusMessages: Record<string, string> = {
    pending: 'has been received and is being reviewed by our team.',
    received: 'has been received and queued for today\'s fresh harvest.',
    awaiting_whatsapp_confirmation: 'has been received! Please reply to confirm your delivery slot and address.',
    whatsapp_pending: 'has been received! Please reply to confirm your delivery slot and address.',
    confirmed: 'is *CONFIRMED*! We are preparing your fresh selection now.',
    processing: 'is currently being *hand-picked, cleaned & prepared* fresh.',
    packed: 'is *PACKED & SEALED* in cold-chain thermal packaging and ready for dispatch.',
    dispatched: 'has been *DISPATCHED* and is on the way to your area!',
    shipped: 'has been *DISPATCHED* and is on the way to your area!',
    out_for_delivery: 'is *OUT FOR DELIVERY*! Our delivery executive will reach your doorstep shortly.',
    delivered: 'has been *DELIVERED*! Thank you for ordering with JIYOO — enjoy your fresh harvest.',
    completed: 'has been *DELIVERED*! Thank you for ordering with JIYOO — enjoy your fresh harvest.',
    cancelled: 'has been *CANCELLED*. Please reply if you need assistance or wish to reorder.',
  };

  const detail = statusMessages[s] || `status is now *${s.replace(/_/g, ' ').toUpperCase()}*.`;
  const lines = [
    `Hello *${cleanName}* 🙏`,
    ``,
    `Update on your *${storeName}* Order *#${orderId}*:`,
    `Your order ${detail}`,
  ];
  if (typeof totalAmount === 'number' && totalAmount > 0) {
    lines.push(`💰 *Order Total:* ₹${totalAmount.toLocaleString('en-IN')}`);
  }
  if (deliverySlot) {
    lines.push(`⏰ *Delivery Slot:* ${deliverySlot}`);
  }
  lines.push(``, `Reply here anytime if you need any help! — *Team ${storeName}*`);

  return `https://wa.me/${target}?text=${encodeURIComponent(lines.join('\n'))}`;
}
