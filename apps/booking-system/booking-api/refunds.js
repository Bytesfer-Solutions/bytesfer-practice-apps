// Refunds: claim the payment in the database first (so it is refunded at most once),
// then ask the gateway, and let the gateway's refund webhook finish the job.
export async function refundPayment(db, gateway, payment, log) {
  const claimed = db.prepare(
    "UPDATE payments SET refund_status = 'requested' WHERE id = ? AND status = 'succeeded' AND refund_status IS NULL",
  ).run(payment.id).changes;
  if (!claimed) return "not_refundable_or_already_requested";
  try {
    const refund = await gateway.createRefund({ paymentId: payment.gateway_payment_id, amountPaise: payment.amount_paise });
    db.prepare("UPDATE payments SET refund_id = ?, needs_refund = 0 WHERE id = ?").run(refund.id, payment.id);
    return "requested";
  } catch (err) {
    // Release the claim and queue it for the refund run: nothing was refunded yet.
    db.prepare("UPDATE payments SET refund_status = NULL, needs_refund = 1 WHERE id = ?").run(payment.id);
    log.warn({ payment_id: payment.id, err: err.message }, "refund error");
    return "failed";
  }
}
