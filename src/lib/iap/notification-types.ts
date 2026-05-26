/**
 * Tipos do payload Apple App Store Server Notifications V2 e dos JWS
 * de transação/renewal info. Cobre apenas o que o backend Lumeon consome.
 *
 * Referência: https://developer.apple.com/documentation/appstoreservernotifications
 *
 * Nota: campos de data vêm como ms-since-epoch (number). A conversão para
 * Date acontece no consumidor.
 */

export type AppleNotificationType =
  | "SUBSCRIBED"
  | "DID_RENEW"
  | "DID_FAIL_TO_RENEW"
  | "EXPIRED"
  | "REFUND"
  | "REFUND_DECLINED"
  | "REFUND_REVERSED"
  | "GRACE_PERIOD_EXPIRED"
  | "DID_CHANGE_RENEWAL_PREF"
  | "DID_CHANGE_RENEWAL_STATUS"
  | "REVOKE"
  | "PRICE_INCREASE"
  | "RENEWAL_EXTENDED"
  | "RENEWAL_EXTENSION"
  | "OFFER_REDEEMED"
  | "CONSUMPTION_REQUEST"
  | "TEST";

export type AppleSubtype =
  | "INITIAL_BUY"
  | "RESUBSCRIBE"
  | "UPGRADE"
  | "DOWNGRADE"
  | "AUTO_RENEW_ENABLED"
  | "AUTO_RENEW_DISABLED"
  | "VOLUNTARY"
  | "BILLING_RETRY"
  | "PRICE_INCREASE"
  | "GRACE_PERIOD"
  | "BILLING_RECOVERY"
  | "PENDING"
  | "ACCEPTED"
  | "PRODUCT_NOT_FOR_SALE"
  | "SUMMARY"
  | "FAILURE";

export type AppleEnvironment = "Sandbox" | "Production";

/** Header decodificado de um JWS Apple. `x5c` é a cadeia de certs (leaf, intermediate, root) em base64-DER. */
export interface JWSDecodedHeader {
  alg: string;
  x5c?: string[];
  kid?: string;
  typ?: string;
}

/**
 * Payload decodificado de `signedTransactionInfo`.
 * Apple docs: JWSTransactionDecodedPayload.
 */
export interface JWSTransactionDecodedPayload {
  transactionId: string;
  originalTransactionId: string;
  bundleId: string;
  productId: string;
  subscriptionGroupIdentifier?: string;
  /** ms since epoch */
  purchaseDate: number;
  /** ms since epoch */
  originalPurchaseDate: number;
  /** ms since epoch — opcional para non-renewables */
  expiresDate?: number;
  quantity: number;
  type: "Auto-Renewable Subscription" | "Non-Consumable" | "Consumable" | "Non-Renewing Subscription";
  appAccountToken?: string;
  inAppOwnershipType: "PURCHASED" | "FAMILY_SHARED";
  /** ms since epoch */
  signedDate: number;
  /** ms since epoch */
  revocationDate?: number;
  revocationReason?: 0 | 1;
  isUpgraded?: boolean;
  offerType?: 1 | 2 | 3;
  offerIdentifier?: string;
  environment: AppleEnvironment;
  transactionReason?: "PURCHASE" | "RENEWAL";
  storefront: string;
  storefrontId: string;
  price?: number;
  currency?: string;
}

/**
 * Payload decodificado de `signedRenewalInfo`.
 * Apple docs: JWSRenewalInfoDecodedPayload.
 */
export interface JWSRenewalInfoDecodedPayload {
  originalTransactionId: string;
  autoRenewProductId: string;
  productId: string;
  /** 0 = disabled, 1 = enabled */
  autoRenewStatus: 0 | 1;
  /** 1 = customer canceled, 2 = billing error, 3 = price increase not consented, 4 = product unavailable */
  expirationIntent?: 1 | 2 | 3 | 4;
  /** 0 = no response yet, 1 = consented, 2 = price increase pending */
  priceIncreaseStatus?: 0 | 1 | 2;
  /** ms since epoch */
  gracePeriodExpiresDate?: number;
  isInBillingRetryPeriod?: boolean;
  /** ms since epoch */
  signedDate: number;
  /** ms since epoch */
  recentSubscriptionStartDate?: number;
  /** ms since epoch */
  renewalDate?: number;
  currency?: string;
  renewalPrice?: number;
  offerType?: 1 | 2 | 3;
  offerIdentifier?: string;
  environment: AppleEnvironment;
}

/**
 * Envelope ASN v2 — corpo do `signedPayload` (JWS) recebido pelo webhook.
 * Apple docs: responseBodyV2DecodedPayload.
 */
export interface ResponseBodyV2DecodedPayload {
  notificationType: AppleNotificationType;
  subtype?: AppleSubtype;
  notificationUUID: string;
  data?: {
    appAppleId?: number;
    bundleId: string;
    bundleVersion?: string;
    environment: AppleEnvironment;
    /** JWS-encoded JWSTransactionDecodedPayload */
    signedTransactionInfo: string;
    /** JWS-encoded JWSRenewalInfoDecodedPayload */
    signedRenewalInfo?: string;
    status?: 1 | 2 | 3 | 4 | 5;
  };
  summary?: {
    requestIdentifier: string;
    appAppleId: number;
    bundleId: string;
    productId: string;
    environment: AppleEnvironment;
    storefrontCountryCodes?: string[];
    failedCount: number;
    succeededCount: number;
  };
  version: string;
  /** ms since epoch */
  signedDate: number;
}
