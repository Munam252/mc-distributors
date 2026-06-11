// M&C Distributors — company identity used on printed invoices and other documents.
//
// These are kept as a single editable file (rather than DB rows) because they
// rarely change. When we build "Settings → Business Profile" in a later pass,
// these will move into the DB and be edited via the UI.

export const COMPANY = {
  name:      "M&C DISTRIBUTOR",
  address:   "B-1290 GROUND FLOOR SIRAJ PLAZA 2 SAIDPUR ROAD RAWALPINDI",
  phone:     "051-4570582",

  // Pakistani tax IDs
  ntn:       "4951693-6",
  stn:       "4951693",
  dsl:       "01-374-0177-078209D",

  // Footer credit (in the sample PDF this is the software vendor — change to brand the system)
  footerPoweredBy: "M&C Distributors Management System",
  footerContact:   "",  // optional contact, leave blank to hide

  // Tax settings
  // Section 236H Advance Tax: 0.5% for filers, 1.0% for non-filers.
  // For now we apply the filer rate uniformly. When per-party filer status drives
  // tax, this will become a function of party.filer.
  withholdingTaxRatePct:  0.5,

  // Default credit terms (days). Used to auto-set Invoice.dueDate when creating
  // a CREDIT invoice — owner can override on the form.
  defaultCreditTermsDays: 30,
};
