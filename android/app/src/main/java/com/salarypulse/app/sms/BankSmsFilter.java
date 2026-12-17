package com.salarypulse.app.sms;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Decides on-device whether an SMS looks like a bank / UPI / card transaction alert.
 *
 * Only messages that pass this filter are ever handed to the web layer. Personal
 * messages (numeric phone-number senders) and OTP / verification messages are
 * dropped here and never leave the native side.
 */
public final class BankSmsFilter {

    private BankSmsFilter() {}

    // Indian DLT business sender IDs, e.g. "VM-HDFCBK", "AD-SBIUPI-S", "JD-ICICIT", "HDFCBK".
    private static final Pattern BUSINESS_SENDER =
            Pattern.compile("^([A-Z]{2}-)?[A-Z0-9]{5,9}(-[A-Z])?$", Pattern.CASE_INSENSITIVE);

    private static final Pattern AMOUNT =
            Pattern.compile("(?:rs\\.?|inr|₹)\\s*([0-9][0-9,]*(?:\\.[0-9]{1,2})?)", Pattern.CASE_INSENSITIVE);

    // Formats without a currency word, e.g. SBI UPI: "A/C X1234 debited by 350.0"
    private static final Pattern BARE_AMOUNT = Pattern.compile(
            "\\b(?:debited|credited)\\s+(?:by|for|with)\\s+([0-9][0-9,]*(?:\\.[0-9]{1,2})?)",
            Pattern.CASE_INSENSITIVE);

    private static final Pattern TXN_WORDS = Pattern.compile(
            "\\b(debited|credited|spent|paid|withdrawn|deducted|sent|received|refund|reversed|purchase|txn|transaction|transferred|deposited)\\b",
            Pattern.CASE_INSENSITIVE);

    private static final Pattern SECURITY_WORDS = Pattern.compile(
            "\\b(otp|one[\\s-]?time[\\s-]?password|verification\\s+code|secret\\s+pin|mpin|cvv)\\b",
            Pattern.CASE_INSENSITIVE);

    private static final Pattern DEBIT_WORDS = Pattern.compile(
            "\\b(debited|spent|paid|withdrawn|deducted|sent|purchase|transferred\\s+from)\\b",
            Pattern.CASE_INSENSITIVE);

    public static boolean isLikelyBankSms(String address, String body) {
        if (address == null || body == null) return false;
        String sender = address.trim();
        if (!BUSINESS_SENDER.matcher(sender).matches()) return false;
        // Pure digits = a personal phone number; never read those.
        if (sender.replace("-", "").matches("^[0-9]+$")) return false;
        if (SECURITY_WORDS.matcher(body).find()) return false;
        boolean hasAmount = AMOUNT.matcher(body).find() || BARE_AMOUNT.matcher(body).find();
        return hasAmount && TXN_WORDS.matcher(body).find();
    }

    /** Returns the first amount in the message, e.g. "1,240.00", or null. */
    public static String extractAmount(String body) {
        if (body == null) return null;
        Matcher m = AMOUNT.matcher(body);
        if (m.find()) return m.group(1);
        Matcher b = BARE_AMOUNT.matcher(body);
        return b.find() ? b.group(1) : null;
    }

    public static boolean looksLikeDebit(String body) {
        return body != null && DEBIT_WORDS.matcher(body).find();
    }

    /** Short sender label for notifications, e.g. "VM-HDFCBK-S" -> "HDFCBK". */
    public static String shortSender(String address) {
        if (address == null) return "Bank";
        String[] parts = address.trim().toUpperCase(Locale.ROOT).split("-");
        for (String p : parts) {
            if (p.length() >= 5) return p;
        }
        return address.trim();
    }
}
