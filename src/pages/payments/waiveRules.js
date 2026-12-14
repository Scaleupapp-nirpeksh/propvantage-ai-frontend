// Who may waive which instalment (matches the server's rule): anyone with the
// payments:waive permission may waive an open instalment, that is one not paid,
// waived or cancelled, with a reason. The server's own plain message is shown
// when it refuses.
export const WAIVE_PERMISSION = 'payments:waive';

const CLOSED = ['paid', 'waived', 'cancelled'];

/** True for an instalment that can still be waived. */
export const isOpenInstallment = (installment) => Boolean(installment) && !CLOSED.includes(installment.status);

/** Show the Waive button? `canWaive` is the person's payments:waive permission. */
export const showWaiveButton = (installment, canWaive) => Boolean(canWaive) && isOpenInstallment(installment);
