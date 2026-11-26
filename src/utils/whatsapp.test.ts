import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createWhatsAppOrderUrl,
  createCustomerOrderStatusWhatsAppUrl,
  normalizeCustomerWhatsAppNumber,
} from './whatsapp';

describe('WhatsApp order & customer status helpers', () => {
  it('includes delivery slot and special instructions in WhatsApp order URL', () => {
    const url = createWhatsAppOrderUrl({
      orderId: 'JY-100001',
      verificationCode: 'WA-ABC123',
      items: [{ name: 'Fresh Rohu Fish', quantity: 2, price: 320, selectedWeight: '1kg', selectedCut: 'Curry Cut' }],
      totalAmount: 640,
      customerName: 'Aarav',
      customerPhone: '+919876543210',
      customerAddress: '12, MG Road, Bengaluru',
      customerPincode: '560084',
      deliverySlot: 'Morning (7:00 AM – 10:00 AM)',
      deliveryInstructions: 'Ring bell once, medium curry cut',
    });

    assert.ok(url.startsWith('https://wa.me/919739391891?text='));
    const decoded = decodeURIComponent(url.split('?text=')[1]);
    assert.ok(decoded.includes('Morning (7:00 AM – 10:00 AM)'));
    assert.ok(decoded.includes('Ring bell once, medium curry cut'));
    assert.ok(decoded.includes('JY-100001'));
  });

  it('normalizes 10-digit Indian customer phones and builds 1-click status update URL', () => {
    assert.equal(normalizeCustomerWhatsAppNumber('98765 43210'), '919876543210');
    assert.equal(normalizeCustomerWhatsAppNumber('+91 98765-43210'), '919876543210');
    assert.equal(normalizeCustomerWhatsAppNumber('123'), null);

    const url = createCustomerOrderStatusWhatsAppUrl({
      customerPhone: '9876543210',
      customerName: 'Aarav',
      orderId: 'JY-200002',
      status: 'out_for_delivery',
      totalAmount: 850,
      deliverySlot: 'Evening (5:00 PM – 8:00 PM)',
    });
    assert.ok(url && url.startsWith('https://wa.me/919876543210?text='));
    const decoded = decodeURIComponent(url!.split('?text=')[1]);
    assert.ok(decoded.includes('OUT FOR DELIVERY'));
    assert.ok(decoded.includes('JY-200002'));
    assert.ok(decoded.includes('Evening (5:00 PM – 8:00 PM)'));
  });
});
