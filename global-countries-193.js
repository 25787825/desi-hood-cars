/**
 * Desi Hood Cars — 193 UN Member Countries, Currencies, Shipping Carriers,
 * Compliance Tiers & Payment Rail Coverage Catalog
 *
 * IMPORTANT COMPLIANCE RULE:
 * Website & catalog browsing is available in all 193 UN member countries,
 * while online Payment & Escrow availability (`escrowVerified`) MUST ONLY be
 * advertised/activated for a country when a licensed payment/escrow provider
 * (Stripe Connect, Escrow.com, PayPal Commerce, or regional PSP) has verified
 * server credentials, webhook signatures, and legal compliance enabled.
 */

(function (globalScope) {
  const RAW_UN_193 = [
    ['AF', 'Afghanistan', 'Asia', 'AFN', '؋', 70.5, 0, 'restricted_high_risk', 'Cross-border card/escrow restricted pending banking & AML clearance.'],
    ['AL', 'Albania', 'Europe', 'ALL', 'L', 93.0, 20, 'stripe_or_paypal', 'Standard European VAT (20%) and customs declaration apply.'],
    ['DZ', 'Algeria', 'Africa', 'DZD', 'د.ج', 134.5, 19, 'local_psp_required', 'Central Bank FX rules apply on cross-border parts imports.'],
    ['AD', 'Andorra', 'Europe', 'EUR', '€', 0.92, 4.5, 'paypal_or_wire', 'EU customs transit declaration required.'],
    ['AO', 'Angola', 'Africa', 'AOA', 'Kz', 895.0, 14, 'local_psp_required', 'SWIFT wire & KYC screening required for cross-border orders.'],
    ['AG', 'Antigua and Barbuda', 'Americas', 'XCD', 'EC$', 2.7, 15, 'paypal_or_wire', 'Regional Caribbean shipping & customs duties apply.'],
    ['AR', 'Argentina', 'Americas', 'ARS', '$', 980.0, 21, 'paypal_or_wire', 'FX conversion & import controls apply.'],
    ['AM', 'Armenia', 'Asia', 'AMD', '֏', 387.0, 20, 'paypal_or_wire', 'Import VAT & Eurasian customs rules apply.'],
    ['AU', 'Australia', 'Oceania', 'AUD', 'A$', 1.52, 10, 'stripe_paypal_escrow', '10% GST & ACL consumer warranty rules apply.'],
    ['AT', 'Austria', 'Europe', 'EUR', '€', 0.92, 20, 'stripe_paypal_escrow', 'EU PSD2 SCA & 14-day distance consumer rights apply.'],
    ['AZ', 'Azerbaijan', 'Asia', 'AZN', '₼', 1.7, 18, 'paypal_or_wire', 'Customs clearance applies above duty-free allowance.'],
    ['BS', 'Bahamas', 'Americas', 'BSD', 'B$', 1.0, 10, 'paypal_or_wire', 'Cross-border freight & 10% VAT apply.'],
    ['BH', 'Bahrain', 'Middle East', 'BHD', '.د.ب', 0.377, 10, 'paypal_or_wire', 'GCC unified customs & 10% VAT apply.'],
    ['BD', 'Bangladesh', 'Asia', 'BDT', '৳', 119.5, 15, 'local_psp_required', 'Bangladesh Bank FX regulations apply for international cards.'],
    ['BB', 'Barbados', 'Americas', 'BBD', 'Bds$', 2.0, 17.5, 'paypal_or_wire', 'Caribbean import VAT applies.'],
    ['BY', 'Belarus', 'Europe', 'BYN', 'Br', 3.27, 20, 'restricted_high_risk', 'Sanctions & cross-border payment restrictions apply.'],
    ['BE', 'Belgium', 'Europe', 'EUR', '€', 0.92, 21, 'stripe_paypal_escrow', 'EU PSD2 SCA & Belgian VAT (21%) apply.'],
    ['BZ', 'Belize', 'Americas', 'BZD', 'BZ$', 2.0, 12.5, 'paypal_or_wire', 'Central America courier clearance applies.'],
    ['BJ', 'Benin', 'Africa', 'XOF', 'CFA', 605.0, 18, 'local_psp_required', 'WAEMU regional banking & AML rules apply.'],
    ['BT', 'Bhutan', 'Asia', 'BTN', 'Nu.', 84.0, 0, 'local_psp_required', 'Cross-border wire clearance required.'],
    ['BO', 'Bolivia', 'Americas', 'BOB', 'Bs.', 6.91, 13, 'local_psp_required', 'SWIFT wire & import permit verification required.'],
    ['BA', 'Bosnia and Herzegovina', 'Europe', 'BAM', 'KM', 1.8, 17, 'paypal_or_wire', 'Import VAT (17%) applies on courier deliveries.'],
    ['BW', 'Botswana', 'Africa', 'BWP', 'P', 13.5, 14, 'paypal_or_wire', 'SACU customs declaration applies.'],
    ['BR', 'Brazil', 'Americas', 'BRL', 'R$', 5.65, 17, 'stripe_paypal', 'CPF/CNPJ tax ID required for international auto parts clearance.'],
    ['BN', 'Brunei', 'Asia', 'BND', 'B$', 1.33, 0, 'paypal_or_wire', 'ASEAN courier rules apply.'],
    ['BG', 'Bulgaria', 'Europe', 'BGN', 'лв', 1.8, 20, 'stripe_paypal_escrow', 'EU PSD2 SCA & 20% VAT apply.'],
    ['BF', 'Burkina Faso', 'Africa', 'XOF', 'CFA', 605.0, 18, 'local_psp_required', 'WAEMU AML compliance required.'],
    ['BI', 'Burundi', 'Africa', 'BIF', 'FBu', 2890.0, 18, 'restricted_high_risk', 'High-risk AML screening required for international wires.'],
    ['CV', 'Cabo Verde', 'Africa', 'CVE', 'Esc', 101.5, 15, 'local_psp_required', 'Central Bank FX authorization applies.'],
    ['KH', 'Cambodia', 'Asia', 'KHR', '៛', 4060.0, 10, 'paypal_or_wire', '10% import VAT applies.'],
    ['CM', 'Cameroon', 'Africa', 'XAF', 'FCFA', 605.0, 19.25, 'local_psp_required', 'CEMAC FX & mobile money settlement rules apply.'],
    ['CA', 'Canada', 'Americas', 'CAD', 'C$', 1.38, 13, 'stripe_paypal_escrow', 'Provincial/Federal GST/HST & CBSA customs rules apply.'],
    ['CF', 'Central African Republic', 'Africa', 'XAF', 'FCFA', 605.0, 19, 'restricted_high_risk', 'Enhanced KYC/AML review required.'],
    ['TD', 'Chad', 'Africa', 'XAF', 'FCFA', 605.0, 18, 'local_psp_required', 'CEMAC FX rules apply.'],
    ['CL', 'Chile', 'Americas', 'CLP', '$', 950.0, 19, 'paypal_or_wire', '19% VAT & RUT customs ID apply.'],
    ['CN', 'China', 'Asia', 'CNY', '¥', 7.12, 13, 'paypal_or_wire', 'SAFE cross-border settlement & CCC parts compliance apply.'],
    ['CO', 'Colombia', 'Americas', 'COP', '$', 4250.0, 19, 'paypal_or_wire', 'DIAN customs declaration & 19% VAT apply.'],
    ['KM', 'Comoros', 'Africa', 'KMF', 'CF', 453.0, 10, 'local_psp_required', 'Wire transfer & customs review required.'],
    ['CG', 'Congo', 'Africa', 'XAF', 'FCFA', 605.0, 18.9, 'local_psp_required', 'CEMAC FX compliance applies.'],
    ['CR', 'Costa Rica', 'Americas', 'CRC', '₡', 515.0, 13, 'paypal_or_wire', '13% VAT & courier customs rules apply.'],
    ['CI', "Cote d'Ivoire", 'Africa', 'XOF', 'CFA', 605.0, 18, 'local_psp_required', 'WAEMU regional PSP & customs rules apply.'],
    ['HR', 'Croatia', 'Europe', 'EUR', '€', 0.92, 25, 'stripe_paypal_escrow', 'EU PSD2 SCA & 25% VAT apply.'],
    ['CU', 'Cuba', 'Americas', 'CUP', '₱', 24.0, 0, 'sanctioned_blocked', 'Sanctions compliance block: cross-border payment & escrow prohibited.'],
    ['CY', 'Cyprus', 'Europe', 'EUR', '€', 0.92, 19, 'stripe_paypal_escrow', 'EU PSD2 SCA & 19% VAT apply.'],
    ['CZ', 'Czechia', 'Europe', 'CZK', 'Kč', 23.2, 21, 'stripe_paypal_escrow', 'EU PSD2 SCA & 21% VAT apply.'],
    ['CD', 'Democratic Republic of the Congo', 'Africa', 'CDF', 'FC', 2840.0, 16, 'restricted_high_risk', 'Enhanced AML/KYC compliance required.'],
    ['DK', 'Denmark', 'Europe', 'DKK', 'kr', 6.86, 25, 'stripe_paypal_escrow', 'EU PSD2 SCA & 25% VAT apply.'],
    ['DJ', 'Djibouti', 'Africa', 'DJF', 'Fdj', 177.7, 10, 'local_psp_required', 'Regional port customs clearance applies.'],
    ['DM', 'Dominica', 'Americas', 'XCD', 'EC$', 2.7, 15, 'paypal_or_wire', '15% VAT applies.'],
    ['DO', 'Dominican Republic', 'Americas', 'DOP', 'RD$', 60.0, 18, 'paypal_or_wire', '18% ITBIS & DGA customs apply.'],
    ['EC', 'Ecuador', 'Americas', 'USD', '$', 1.0, 15, 'paypal_or_wire', 'USD settlement; 15% IVA & SENAE rules apply.'],
    ['EG', 'Egypt', 'Africa', 'EGP', 'E£', 49.2, 14, 'local_psp_required', 'Central Bank FX limits & CBE import regulations apply.'],
    ['SV', 'El Salvador', 'Americas', 'USD', '$', 1.0, 13, 'paypal_or_wire', '13% IVA & courier customs clearance apply.'],
    ['GQ', 'Equatorial Guinea', 'Africa', 'XAF', 'FCFA', 605.0, 15, 'local_psp_required', 'CEMAC FX screening applies.'],
    ['ER', 'Eritrea', 'Africa', 'ERN', 'Nfk', 15.0, 5, 'restricted_high_risk', 'Correspondent banking restrictions apply.'],
    ['EE', 'Estonia', 'Europe', 'EUR', '€', 0.92, 22, 'stripe_paypal_escrow', 'EU PSD2 SCA & 22% VAT apply.'],
    ['SZ', 'Eswatini', 'Africa', 'SZL', 'E', 17.8, 15, 'local_psp_required', 'SACU customs declaration applies.'],
    ['ET', 'Ethiopia', 'Africa', 'ETB', 'Br', 120.0, 15, 'local_psp_required', 'NBE FX approval required for cross-border payments.'],
    ['FJ', 'Fiji', 'Oceania', 'FJD', 'FJ$', 2.25, 15, 'paypal_or_wire', '15% VAT & FRCS customs apply.'],
    ['FI', 'Finland', 'Europe', 'EUR', '€', 0.92, 25.5, 'stripe_paypal_escrow', 'EU PSD2 SCA & 25.5% VAT apply.'],
    ['FR', 'France', 'Europe', 'EUR', '€', 0.92, 20, 'stripe_paypal_escrow', 'EU PSD2 SCA & 20% TVA apply.'],
    ['GA', 'Gabon', 'Africa', 'XAF', 'FCFA', 605.0, 18, 'local_psp_required', 'CEMAC FX & customs rules apply.'],
    ['GM', 'Gambia', 'Africa', 'GMD', 'D', 70.5, 15, 'local_psp_required', '15% VAT applies.'],
    ['GE', 'Georgia', 'Asia', 'GEL', '₾', 2.72, 18, 'paypal_or_wire', 'RS.ge courier customs above 300 GEL applies.'],
    ['DE', 'Germany', 'Europe', 'EUR', '€', 0.92, 19, 'stripe_paypal_escrow', 'EU PSD2 SCA, 19% MwSt & BaFin escrow rules apply.'],
    ['GH', 'Ghana', 'Africa', 'GHS', '₵', 15.8, 15, 'local_psp_required', 'Bank of Ghana & MoMo/Card PSP rules apply.'],
    ['GR', 'Greece', 'Europe', 'EUR', '€', 0.92, 24, 'stripe_paypal_escrow', 'EU PSD2 SCA & 24% VAT apply.'],
    ['GD', 'Grenada', 'Americas', 'XCD', 'EC$', 2.7, 15, 'paypal_or_wire', '15% VAT applies.'],
    ['GT', 'Guatemala', 'Americas', 'GTQ', 'Q', 7.72, 12, 'paypal_or_wire', 'SAT customs & 12% IVA apply.'],
    ['GN', 'Guinea', 'Africa', 'GNF', 'FG', 8620.0, 18, 'local_psp_required', 'AML screening & wire settlement apply.'],
    ['GW', 'Guinea-Bissau', 'Africa', 'XOF', 'CFA', 605.0, 19, 'local_psp_required', 'WAEMU FX compliance applies.'],
    ['GY', 'Guyana', 'Americas', 'GYD', 'G$', 209.0, 14, 'paypal_or_wire', '14% VAT & GRA clearance apply.'],
    ['HT', 'Haiti', 'Americas', 'HTG', 'G', 132.0, 10, 'restricted_high_risk', 'Enhanced AML/sanctions screening required.'],
    ['HN', 'Honduras', 'Americas', 'HNL', 'L', 25.0, 15, 'paypal_or_wire', '15% ISV & SAR customs apply.'],
    ['HU', 'Hungary', 'Europe', 'HUF', 'Ft', 370.0, 27, 'stripe_paypal_escrow', 'EU PSD2 SCA & 27% VAT apply.'],
    ['IS', 'Iceland', 'Europe', 'ISK', 'kr', 138.0, 24, 'stripe_paypal', 'EEA compliance & 24% VSK apply.'],
    ['IN', 'India', 'Asia', 'INR', '₹', 84.0, 18, 'stripe_paypal', 'RBI e-mandate/FEMA rules & 18%-28% auto-parts GST apply.'],
    ['ID', 'Indonesia', 'Asia', 'IDR', 'Rp', 15650.0, 11, 'paypal_or_wire', '11% PPN & Bea Cukai NPWP customs apply.'],
    ['IR', 'Iran', 'Middle East', 'IRR', '﷼', 42000.0, 9, 'sanctioned_blocked', 'Sanctions compliance block: cross-border payment & escrow prohibited.'],
    ['IQ', 'Iraq', 'Middle East', 'IQD', 'ع.د', 1310.0, 0, 'restricted_high_risk', 'CBI compliance & enhanced AML verification required.'],
    ['IE', 'Ireland', 'Europe', 'EUR', '€', 0.92, 23, 'stripe_paypal_escrow', 'EU PSD2 SCA & 23% VAT apply.'],
    ['IL', 'Israel', 'Middle East', 'ILS', '₪', 3.72, 17, 'stripe_paypal', '17% VAT & customs declaration apply.'],
    ['IT', 'Italy', 'Europe', 'EUR', '€', 0.92, 22, 'stripe_paypal_escrow', 'EU PSD2 SCA & 22% IVA apply.'],
    ['JM', 'Jamaica', 'Americas', 'JMD', 'J$', 157.0, 15, 'paypal_or_wire', '15% GCT & JCA customs apply.'],
    ['JP', 'Japan', 'Asia', 'JPY', '¥', 154.0, 10, 'stripe_paypal_escrow', 'FSA Payment Services compliance & 10% consumption tax apply.'],
    ['JO', 'Jordan', 'Middle East', 'JOD', 'د.ا', 0.709, 16, 'paypal_or_wire', '16% GST & Jordan Customs clearance apply.'],
    ['KZ', 'Kazakhstan', 'Asia', 'KZT', '₸', 490.0, 12, 'paypal_or_wire', '12% VAT & EAEU customs rules apply.'],
    ['KE', 'Kenya', 'Africa', 'KES', 'KSh', 129.0, 16, 'local_psp_required', 'CBK rules, M-Pesa/Card rails & 16% VAT apply.'],
    ['KI', 'Kiribati', 'Oceania', 'AUD', 'A$', 1.52, 12.5, 'local_psp_required', 'Remote Pacific freight rules apply.'],
    ['KP', 'North Korea', 'Asia', 'KPW', '₩', 900.0, 0, 'sanctioned_blocked', 'UN/OFAC comprehensive sanctions: all transactions prohibited.'],
    ['KR', 'South Korea', 'Asia', 'KRW', '₩', 1380.0, 10, 'stripe_paypal', 'PCC personal customs code & 10% VAT apply.'],
    ['KW', 'Kuwait', 'Middle East', 'KWD', 'د.ك', 0.307, 0, 'paypal_or_wire', 'GCC customs declaration applies on auto parts.'],
    ['KG', 'Kyrgyzstan', 'Asia', 'KGS', 'с', 86.0, 12, 'local_psp_required', '12% VAT & customs rules apply.'],
    ['LA', 'Laos', 'Asia', 'LAK', '₭', 21900.0, 10, 'local_psp_required', '10% VAT & BOL FX rules apply.'],
    ['LV', 'Latvia', 'Europe', 'EUR', '€', 0.92, 21, 'stripe_paypal_escrow', 'EU PSD2 SCA & 21% VAT apply.'],
    ['LB', 'Lebanon', 'Middle East', 'LBP', 'ل.ل', 89500.0, 11, 'restricted_high_risk', 'Banking restrictions; enhanced AML verification required.'],
    ['LS', 'Lesotho', 'Africa', 'LSL', 'L', 17.8, 15, 'local_psp_required', 'SACU customs declaration applies.'],
    ['LR', 'Liberia', 'Africa', 'LRD', 'L$', 192.0, 10, 'local_psp_required', 'CBL FX verification applies.'],
    ['LY', 'Libya', 'Africa', 'LYD', 'ل.د', 4.82, 0, 'restricted_high_risk', 'Enhanced AML/sanctions screening required.'],
    ['LI', 'Liechtenstein', 'Europe', 'CHF', 'CHF', 0.88, 8.1, 'stripe_paypal_escrow', 'Swiss/EEA customs & 8.1% VAT apply.'],
    ['LT', 'Lithuania', 'Europe', 'EUR', '€', 0.92, 21, 'stripe_paypal_escrow', 'EU PSD2 SCA & 21% VAT apply.'],
    ['LU', 'Luxembourg', 'Europe', 'EUR', '€', 0.92, 17, 'stripe_paypal_escrow', 'EU PSD2 SCA & 17% VAT apply.'],
    ['MG', 'Madagascar', 'Africa', 'MGA', 'Ar', 4580.0, 20, 'local_psp_required', '20% VAT & customs clearance apply.'],
    ['MW', 'Malawi', 'Africa', 'MWK', 'MK', 1735.0, 16.5, 'local_psp_required', 'RBM FX authorization required.'],
    ['MY', 'Malaysia', 'Asia', 'MYR', 'RM', 4.35, 10, 'stripe_paypal', 'Bank Negara Malaysia compliance & 10% SST apply.'],
    ['MV', 'Maldives', 'Asia', 'MVR', 'Rf', 15.4, 8, 'paypal_or_wire', '8% GST & customs apply.'],
    ['ML', 'Mali', 'Africa', 'XOF', 'CFA', 605.0, 18, 'restricted_high_risk', 'Enhanced AML screening required.'],
    ['MT', 'Malta', 'Europe', 'EUR', '€', 0.92, 18, 'stripe_paypal_escrow', 'EU PSD2 SCA & 18% VAT apply.'],
    ['MH', 'Marshall Islands', 'Oceania', 'USD', '$', 1.0, 4, 'local_psp_required', 'Pacific customs & freight rules apply.'],
    ['MR', 'Mauritania', 'Africa', 'MRU', 'UM', 39.8, 16, 'local_psp_required', '16% VAT & customs rules apply.'],
    ['MU', 'Mauritius', 'Africa', 'MUR', '₨', 46.2, 15, 'paypal_or_wire', '15% VAT & MRA customs apply.'],
    ['MX', 'Mexico', 'Americas', 'MXN', 'Mex$', 19.8, 16, 'stripe_paypal', 'SAT RFC customs ID & 16% IVA apply.'],
    ['FM', 'Micronesia', 'Oceania', 'USD', '$', 1.0, 0, 'local_psp_required', 'Pacific freight clearance applies.'],
    ['MD', 'Moldova', 'Europe', 'MDL', 'L', 17.8, 20, 'paypal_or_wire', '20% VAT applies.'],
    ['MC', 'Monaco', 'Europe', 'EUR', '€', 0.92, 20, 'stripe_paypal_escrow', 'French/EU VAT zone compliance applies.'],
    ['MN', 'Mongolia', 'Asia', 'MNT', '₮', 3400.0, 10, 'paypal_or_wire', '10% VAT & Mongolian Customs apply.'],
    ['ME', 'Montenegro', 'Europe', 'EUR', '€', 0.92, 21, 'paypal_or_wire', '21% VAT applies.'],
    ['MA', 'Morocco', 'Africa', 'MAD', 'د.م.', 9.9, 20, 'paypal_or_wire', 'Office des Changes FX rules & 20% VAT apply.'],
    ['MZ', 'Mozambique', 'Africa', 'MZN', 'MT', 63.9, 16, 'local_psp_required', '16% VAT & Bank of Mozambique FX rules apply.'],
    ['MM', 'Myanmar', 'Asia', 'MMK', 'K', 2100.0, 5, 'restricted_high_risk', 'Strict sanctions/correspondent banking screening required.'],
    ['NA', 'Namibia', 'Africa', 'NAD', 'N$', 17.8, 15, 'local_psp_required', 'SACU customs & 15% VAT apply.'],
    ['NR', 'Nauru', 'Oceania', 'AUD', 'A$', 1.52, 0, 'local_psp_required', 'Pacific freight clearance applies.'],
    ['NP', 'Nepal', 'Asia', 'NPR', '₨', 134.4, 13, 'local_psp_required', 'NRB FX controls apply on cross-border card orders.'],
    ['NL', 'Netherlands', 'Europe', 'EUR', '€', 0.92, 21, 'stripe_paypal_escrow', 'EU PSD2 SCA & 21% BTW apply.'],
    ['NZ', 'New Zealand', 'Oceania', 'NZD', 'NZ$', 1.66, 15, 'stripe_paypal_escrow', '15% GST & Consumer Guarantees Act apply.'],
    ['NI', 'Nicaragua', 'Americas', 'NIO', 'C$', 36.8, 15, 'restricted_high_risk', 'Enhanced compliance & AML screening required.'],
    ['NE', 'Niger', 'Africa', 'XOF', 'CFA', 605.0, 19, 'restricted_high_risk', 'Enhanced compliance screening required.'],
    ['NG', 'Nigeria', 'Africa', 'NGN', '₦', 1650.0, 7.5, 'local_psp_required', 'CBN FX rules & Paystack/Flutterwave/Wire rails apply.'],
    ['MK', 'North Macedonia', 'Europe', 'MKD', 'ден', 56.5, 18, 'paypal_or_wire', '18% VAT applies.'],
    ['NO', 'Norway', 'Europe', 'NOK', 'kr', 10.9, 25, 'stripe_paypal_escrow', 'VOEC VAT collection & EEA SCA rules apply.'],
    ['OM', 'Oman', 'Middle East', 'OMR', 'ر.ع.', 0.385, 5, 'paypal_or_wire', 'GCC unified customs & 5% VAT apply.'],
    ['PK', 'Pakistan', 'Asia', 'PKR', 'Rs ', 278.0, 18, 'local_psp_required', 'SBP cross-border FX/remittance rules apply; COD & Raast/IBFT supported locally where seller verified.'],
    ['PW', 'Palau', 'Oceania', 'USD', '$', 1.0, 0, 'paypal_or_wire', 'Pacific courier clearance applies.'],
    ['PA', 'Panama', 'Americas', 'PAB', 'B/.', 1.0, 7, 'paypal_or_wire', '7% ITBMS & ANA customs clearance apply.'],
    ['PG', 'Papua New Guinea', 'Oceania', 'PGK', 'K', 3.95, 10, 'local_psp_required', '10% GST & BPNG FX approval apply.'],
    ['PY', 'Paraguay', 'Americas', 'PYG', '₲', 7750.0, 10, 'paypal_or_wire', '10% IVA applies.'],
    ['PE', 'Peru', 'Americas', 'PEN', 'S/', 3.76, 18, 'paypal_or_wire', '18% IGV & SUNAT customs apply.'],
    ['PH', 'Philippines', 'Asia', 'PHP', '₱', 58.2, 12, 'paypal_or_wire', '12% VAT & BOC de minimis 10,000 PHP threshold apply.'],
    ['PL', 'Poland', 'Europe', 'PLN', 'zł', 3.98, 23, 'stripe_paypal_escrow', 'EU PSD2 SCA & 23% VAT apply.'],
    ['PT', 'Portugal', 'Europe', 'EUR', '€', 0.92, 23, 'stripe_paypal_escrow', 'EU PSD2 SCA & 23% IVA apply.'],
    ['QA', 'Qatar', 'Middle East', 'QAR', 'ر.ق', 3.64, 0, 'paypal_or_wire', 'GCC customs clearance applies.'],
    ['RO', 'Romania', 'Europe', 'RON', 'lei', 4.58, 19, 'stripe_paypal_escrow', 'EU PSD2 SCA & 19% TVA apply.'],
    ['RU', 'Russia', 'Europe', 'RUB', '₽', 96.0, 20, 'restricted_high_risk', 'International card networks & SWIFT restrictions apply.'],
    ['RW', 'Rwanda', 'Africa', 'RWF', 'RF', 1360.0, 18, 'local_psp_required', '18% VAT & RRA customs clearance apply.'],
    ['KN', 'Saint Kitts and Nevis', 'Americas', 'XCD', 'EC$', 2.7, 17, 'paypal_or_wire', '17% VAT applies.'],
    ['LC', 'Saint Lucia', 'Americas', 'XCD', 'EC$', 2.7, 12.5, 'paypal_or_wire', '12.5% VAT applies.'],
    ['VC', 'Saint Vincent and the Grenadines', 'Americas', 'XCD', 'EC$', 2.7, 16, 'paypal_or_wire', '16% VAT applies.'],
    ['WS', 'Samoa', 'Oceania', 'WST', 'WS$', 2.78, 15, 'local_psp_required', '15% VAGST applies.'],
    ['SM', 'San Marino', 'Europe', 'EUR', '€', 0.92, 17, 'paypal_or_wire', 'EU customs transit rules apply.'],
    ['ST', 'Sao Tome and Principe', 'Africa', 'STN', 'Db', 22.5, 15, 'local_psp_required', 'Wire transfer clearance applies.'],
    ['SA', 'Saudi Arabia', 'Middle East', 'SAR', 'SAR ', 3.75, 15, 'paypal_or_wire', 'SAMA payment compliance, 15% VAT & ZATCA/SABER rules apply.'],
    ['SN', 'Senegal', 'Africa', 'XOF', 'CFA', 605.0, 18, 'local_psp_required', 'WAEMU banking & customs rules apply.'],
    ['RS', 'Serbia', 'Europe', 'RSD', 'din.', 107.8, 20, 'paypal_or_wire', '20% VAT & customs rules apply.'],
    ['SC', 'Seychelles', 'Africa', 'SCR', '₨', 14.2, 15, 'paypal_or_wire', '15% VAT applies.'],
    ['SL', 'Sierra Leone', 'Africa', 'SLE', 'Le', 22.6, 15, 'local_psp_required', '15% GST & wire settlement apply.'],
    ['SG', 'Singapore', 'Asia', 'SGD', 'S$', 1.33, 9, 'stripe_paypal_escrow', 'MAS PSA payment compliance & 9% GST apply.'],
    ['SK', 'Slovakia', 'Europe', 'EUR', '€', 0.92, 20, 'stripe_paypal_escrow', 'EU PSD2 SCA & 20% VAT apply.'],
    ['SI', 'Slovenia', 'Europe', 'EUR', '€', 0.92, 22, 'stripe_paypal_escrow', 'EU PSD2 SCA & 22% DDV apply.'],
    ['SB', 'Solomon Islands', 'Oceania', 'SBD', 'SI$', 8.45, 10, 'local_psp_required', 'Pacific customs clearance applies.'],
    ['SO', 'Somalia', 'Africa', 'SOS', 'Sh', 571.0, 0, 'restricted_high_risk', 'Enhanced KYC/AML verification mandatory.'],
    ['ZA', 'South Africa', 'Africa', 'ZAR', 'R', 17.8, 15, 'paypal_or_wire', 'SARB exchange control & 15% SARS VAT apply.'],
    ['SS', 'South Sudan', 'Africa', 'SSP', '£', 3100.0, 18, 'restricted_high_risk', 'Enhanced AML/sanctions screening mandatory.'],
    ['ES', 'Spain', 'Europe', 'EUR', '€', 0.92, 21, 'stripe_paypal_escrow', 'EU PSD2 SCA & 21% IVA apply.'],
    ['LK', 'Sri Lanka', 'Asia', 'LKR', 'Rs', 293.0, 18, 'local_psp_required', '18% VAT & CBSL FX guidelines apply.'],
    ['SD', 'Sudan', 'Africa', 'SDG', '£', 601.0, 17, 'restricted_high_risk', 'Strict correspondent banking & AML screening required.'],
    ['SR', 'Suriname', 'Americas', 'SRD', '$', 34.5, 10, 'local_psp_required', '10% BTW applies.'],
    ['SE', 'Sweden', 'Europe', 'SEK', 'kr', 10.6, 25, 'stripe_paypal_escrow', 'EU PSD2 SCA & 25% Moms apply.'],
    ['CH', 'Switzerland', 'Europe', 'CHF', 'CHF', 0.88, 8.1, 'stripe_paypal_escrow', 'FINMA escrow compliance & 8.1% MWST apply.'],
    ['SY', 'Syria', 'Middle East', 'SYP', '£S', 13000.0, 0, 'sanctioned_blocked', 'Sanctions compliance block: cross-border payment & escrow prohibited.'],
    ['TJ', 'Tajikistan', 'Asia', 'TJS', 'ЅМ', 10.65, 15, 'local_psp_required', '15% VAT & customs rules apply.'],
    ['TZ', 'Tanzania', 'Africa', 'TZS', 'TSh', 2680.0, 18, 'local_psp_required', 'TRA customs & 18% VAT apply.'],
    ['TH', 'Thailand', 'Asia', 'THB', '฿', 33.9, 7, 'stripe_paypal', 'BOT cross-border compliance & 7% VAT apply.'],
    ['TL', 'Timor-Leste', 'Asia', 'USD', '$', 1.0, 2.5, 'local_psp_required', '2.5% sales tax & customs apply.'],
    ['TG', 'Togo', 'Africa', 'XOF', 'CFA', 605.0, 18, 'local_psp_required', 'WAEMU regional banking applies.'],
    ['TO', 'Tonga', 'Oceania', 'TOP', 'T$', 2.34, 15, 'local_psp_required', '15% CT applies.'],
    ['TT', 'Trinidad and Tobago', 'Americas', 'TTD', 'TT$', 6.78, 12.5, 'paypal_or_wire', '12.5% VAT & customs clearance apply.'],
    ['TN', 'Tunisia', 'Africa', 'TND', 'د.ت', 3.12, 19, 'local_psp_required', 'BCT currency allocation rules apply.'],
    ['TR', 'Turkey', 'Europe', 'TRY', '₺', 34.4, 20, 'paypal_or_wire', 'Turkish Customs TC ID & 20% KDV + import duty apply.'],
    ['TM', 'Turkmenistan', 'Asia', 'TMT', 'm', 3.5, 15, 'restricted_high_risk', 'Central Bank FX controls apply.'],
    ['TV', 'Tuvalu', 'Oceania', 'AUD', 'A$', 1.52, 7, 'local_psp_required', 'Pacific freight clearance applies.'],
    ['UG', 'Uganda', 'Africa', 'UGX', 'USh', 3680.0, 18, 'local_psp_required', '18% VAT & URA clearance apply.'],
    ['UA', 'Ukraine', 'Europe', 'UAH', '₴', 41.3, 20, 'paypal_or_wire', 'NBU cross-border FX limits & 20% VAT apply.'],
    ['AE', 'United Arab Emirates', 'Middle East', 'AED', 'AED ', 3.67, 5, 'stripe_paypal_escrow', 'CBUAE compliance, GCC customs & 5% VAT apply.'],
    ['GB', 'United Kingdom', 'Europe', 'GBP', '£', 0.79, 20, 'stripe_paypal_escrow', 'UK FCA compliance, Consumer Rights Act & 20% VAT apply.'],
    ['US', 'United States', 'Americas', 'USD', '$', 1.0, 0, 'stripe_paypal_escrow', 'US FinCEN AML rules, State sales tax & DOT parts safety rules apply.'],
    ['UY', 'Uruguay', 'Americas', 'UYU', '$U', 41.5, 22, 'paypal_or_wire', '22% IVA & DNA courier clearance apply.'],
    ['UZ', 'Uzbekistan', 'Asia', 'UZS', 'soʻm', 12800.0, 12, 'local_psp_required', '12% VAT & customs limits apply.'],
    ['VU', 'Vanuatu', 'Oceania', 'VUV', 'VT', 119.0, 15, 'local_psp_required', '15% VAT applies.'],
    ['VE', 'Venezuela', 'Americas', 'VES', 'Bs.', 43.0, 16, 'restricted_high_risk', 'Sanctions/correspondent banking restrictions apply.'],
    ['VN', 'Vietnam', 'Asia', 'VND', '₫', 25300.0, 10, 'paypal_or_wire', '10% VAT & SBV FX rules apply.'],
    ['YE', 'Yemen', 'Middle East', 'YER', '﷼', 250.0, 5, 'restricted_high_risk', 'Strict sanctions/correspondent banking screening mandatory.'],
    ['ZM', 'Zambia', 'Africa', 'ZMW', 'ZK', 26.8, 16, 'local_psp_required', '16% VAT & ZRA clearance apply.'],
    ['ZW', 'Zimbabwe', 'Africa', 'ZWL', 'ZiG', 25.0, 15, 'restricted_high_risk', 'Enhanced AML/sanctions screening mandatory.']
  ];

  function buildShippingForCountry(iso2, region) {
    if (iso2 === 'PK') {
      return ['TCS Overland Domestic (PK)', 'Leopards Auto Courier (PK)', 'DHL Express Worldwide', 'FedEx International Priority'];
    }
    if (iso2 === 'AE' || iso2 === 'SA' || iso2 === 'QA' || iso2 === 'KW' || iso2 === 'OM' || iso2 === 'BH') {
      return ['Aramex GCC Express', 'DHL Express Worldwide', 'FedEx International Priority'];
    }
    if (iso2 === 'US' || iso2 === 'CA') {
      return ['UPS Worldwide Expedited', 'FedEx International Priority', 'DHL Express Worldwide'];
    }
    if (region === 'Europe') {
      return ['DHL Express EuroPlus', 'UPS Express Saver', 'FedEx International Priority'];
    }
    return ['DHL Express Worldwide', 'FedEx International Priority', 'Aramex Global Air Freight'];
  }

  function buildPaymentRails(iso2, tier) {
    if (tier === 'sanctioned_blocked') {
      return ['Transactions Blocked (Sanctions Compliance)'];
    }
    if (iso2 === 'PK') {
      return ['Cash on Delivery (Verified Domestic)', 'Raast / IBFT Bank Transfer (Pending PSP Onboarding)', 'Cross-Border Card Escrow (Awaiting Provider Activation)'];
    }
    if (tier === 'stripe_paypal_escrow') {
      return ['Cards (Visa / Mastercard / Amex)', 'Apple Pay / Google Pay', 'Licensed Escrow Hold (Stripe / Escrow.com / PayPal when active)', 'SWIFT / SEPA Bank Transfer'];
    }
    if (tier === 'stripe_paypal') {
      return ['Cards (Visa / Mastercard)', 'PayPal Commerce (when active)', 'SWIFT Bank Wire', 'Cash on Delivery (Local Only)'];
    }
    if (tier === 'paypal_or_wire') {
      return ['PayPal Cross-Border (when active)', 'International SWIFT Wire', 'Local Verified Seller Settlement'];
    }
    return ['Local Bank Transfer / Direct Verified Seller Arrangement', 'SWIFT International Wire (Subject to Central Bank / AML Check)'];
  }

  const GLOBAL_193_COUNTRIES = RAW_UN_193.map(([iso2, name, region, currency, symbol, fxRateUsd, vatPct, providerTier, complianceNote]) => ({
    iso2,
    name,
    region,
    currency,
    symbol,
    fxRateUsd,
    vatPct,
    providerTier,
    sanctionedBlocked: providerTier === 'sanctioned_blocked',
    highRiskKycMandatory: providerTier === 'restricted_high_risk' || providerTier === 'sanctioned_blocked',
    supportedProviders: providerTier === 'stripe_paypal_escrow'
      ? ['stripe', 'escrow_com', 'paypal']
      : providerTier === 'stripe_paypal'
        ? ['stripe', 'paypal']
        : providerTier === 'paypal_or_wire'
          ? ['paypal']
          : [],
    shippingOptions: buildShippingForCountry(iso2, region),
    paymentRails: buildPaymentRails(iso2, providerTier),
    complianceNote,
    escrowVerifiedLive: false // Strictly false until verified server credentials + Admin legal activation confirm coverage
  }));

  const COUNTRY_MAP = {};
  GLOBAL_193_COUNTRIES.forEach(c => {
    COUNTRY_MAP[c.iso2] = c;
    COUNTRY_MAP[c.name.toLowerCase()] = c;
  });

  function findGlobalCountry(codeOrName = '') {
    const key = String(codeOrName || '').trim();
    if (!key) return null;
    if (key.toUpperCase() === 'UK') return COUNTRY_MAP['GB'] || null;
    return COUNTRY_MAP[key.toUpperCase()] || COUNTRY_MAP[key.toLowerCase()] || null;
  }

  globalScope.GLOBAL_193_COUNTRIES = GLOBAL_193_COUNTRIES;
  globalScope.findGlobalCountry = findGlobalCountry;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { GLOBAL_193_COUNTRIES, findGlobalCountry };
  }
})(typeof window !== 'undefined' ? window : globalThis);
