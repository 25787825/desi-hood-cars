/**
 * Manual Supabase Connection & Cloud Sync Engine (No MCP / No Plugins)
 * Project: Desi Hood Cars by AHMAD RAZA
 */

const SUPABASE_CONFIG = {
  url: "https://rktpglykpwxydaqrurom.supabase.co",
  publishableKey: "sb_publishable_aLujgd3kkEvwcHfkQxQKng_M7_JNsX2"
};

let supabaseClient = null;
const supabaseSyncState = {
  connected: false,
  schemaReady: false,
  lastCheckedAt: null,
  lastMessage: "Initializing manual Supabase client..."
};

function initSupabaseClient() {
  try {
    if (window.supabase && typeof window.supabase.createClient === "function") {
      supabaseClient = window.supabase.createClient(
        SUPABASE_CONFIG.url,
        SUPABASE_CONFIG.publishableKey,
        {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: false
          }
        }
      );
      supabaseSyncState.connected = true;
      supabaseSyncState.lastMessage = "Supabase JS client initialized manually.";
      return supabaseClient;
    }
    supabaseSyncState.lastMessage = "Supabase JS SDK not loaded; running offline/localStorage mode.";
  } catch (err) {
    console.warn("Supabase client init error:", err);
    supabaseSyncState.lastMessage = err.message || "Client init failed";
  }
  return null;
}

// Field mappers between app camelCase and Postgres snake_case
function mapDealerToRow(d) {
  return {
    id: d.id,
    name: d.name,
    owner: d.owner || "",
    email: d.email || "",
    password_hash: d.passwordHash || "",
    phone: d.phone || "",
    whatsapp: d.whatsapp || "",
    location: d.location || "",
    country: d.country || "US",
    address: d.address || "",
    license: d.license || "",
    avatar: d.avatar || "",
    description: d.description || "",
    rating: Number(d.rating || 5.0),
    reviews_count: Number(d.reviewsCount || 1),
    verified: d.verified !== false,
    banned: Boolean(d.banned),
    ban_reason: d.banReason || "",
    banned_at: d.bannedAt || null,
    total_cars_sold: Number(d.totalCarsSold || 0),
    total_sales_volume: Number(d.totalSalesVolume || 0),
    member_since: d.memberSince || ""
  };
}

function mapRowToDealer(row) {
  return {
    id: row.id,
    name: row.name,
    owner: row.owner || "",
    email: row.email || "",
    passwordHash: row.password_hash || "",
    resetTokenHash: row.reset_token_hash || "",
    resetTokenExpires: row.reset_token_expires || null,
    phone: row.phone || "",
    whatsapp: row.whatsapp || "",
    location: row.location || "",
    country: row.country || "US",
    address: row.address || "",
    license: row.license || "",
    avatar: row.avatar || "",
    description: row.description || "",
    rating: Number(row.rating || 5.0),
    reviewsCount: Number(row.reviews_count || 1),
    verified: Boolean(row.verified),
    banned: Boolean(row.banned),
    banReason: row.ban_reason || "",
    bannedAt: row.banned_at || null,
    totalCarsSold: Number(row.total_cars_sold || 0),
    totalSalesVolume: Number(row.total_sales_volume || 0),
    memberSince: row.member_since || ""
  };
}

function mapCarToRow(c) {
  const cleanFeatures = (Array.isArray(c.features) ? c.features : []).filter(
    f => typeof f === "string" && !f.startsWith("__OLD_META__:")
  );
  const meta = {};
  if (c.color) meta.color = c.color;
  if (c.location) meta.location = c.location;
  if (c.engine) meta.engine = c.engine;
  if (Array.isArray(c.images) && c.images.length) meta.images = c.images;
  if (c.isOldCar) meta.isOldCar = true;
  if (c.kilometers !== undefined && c.kilometers !== null && c.kilometers !== "") {
    meta.kilometers = Number(c.kilometers);
  }
  if (c.workingDetails) meta.workingDetails = c.workingDetails;
  if (Object.keys(meta).length > 0) {
    cleanFeatures.push("__OLD_META__:" + JSON.stringify(meta));
  }

  const primaryImg = c.imageUrl || c.image || "";
  return {
    id: c.id,
    dealer_id: c.dealerId,
    country: c.country || "US",
    make: c.make,
    model: c.model,
    year: Number(c.year),
    price: Number(c.price),
    mileage: Number(c.mileage || 0),
    body_style: c.bodyStyle || "Sedan",
    fuel_type: c.fuelType || "Gasoline",
    transmission: c.transmission || "Automatic",
    condition: c.condition || "Used",
    horsepower: c.horsepower ? Number(c.horsepower) : null,
    vin: c.vin || "",
    image: primaryImg,
    image_url: primaryImg,
    location: c.location || "",
    description: c.description || "",
    features: cleanFeatures,
    status: c.status === "sold" ? "sold" : "active",
    sold_date: c.soldDate || null,
    featured: Boolean(c.featured),
    created_at: c.createdAt || new Date().toISOString()
  };
}

function mapRowToCar(row) {
  const rawFeatures = Array.isArray(row.features) ? row.features : [];
  let meta = {};
  const cleanFeatures = [];
  for (const item of rawFeatures) {
    if (typeof item === "string" && item.startsWith("__OLD_META__:")) {
      try {
        meta = JSON.parse(item.slice("__OLD_META__:".length)) || {};
      } catch {
        // ignore malformed meta
      }
    } else {
      cleanFeatures.push(item);
    }
  }

  const primaryImage = row.image_url || row.image || "";
  const galleryImages = Array.isArray(meta.images) && meta.images.length
    ? meta.images
    : (primaryImage ? [primaryImage] : []);

  return {
    id: row.id,
    dealerId: row.dealer_id,
    country: row.country || "US",
    location: row.location || meta.location || "",
    make: row.make,
    model: row.model,
    year: Number(row.year),
    price: Number(row.price),
    mileage: Number(row.mileage || 0),
    kilometers: meta.kilometers !== undefined ? Number(meta.kilometers) : Math.round(Number(row.mileage || 0) * 1.60934),
    color: meta.color || "",
    engine: meta.engine || row.fuel_type || "",
    isOldCar: Boolean(meta.isOldCar || row.condition === "Old Car" || row.condition === "Used"),
    workingDetails: meta.workingDetails || null,
    bodyStyle: row.body_style || "Sedan",
    fuelType: row.fuel_type || "Gasoline",
    transmission: row.transmission || "Automatic",
    condition: row.condition || "Used",
    horsepower: row.horsepower,
    vin: row.vin || "",
    image: primaryImage,
    imageUrl: primaryImage,
    images: galleryImages,
    description: row.description || "",
    features: cleanFeatures,
    status: row.status === "sold" ? "sold" : "active",
    soldDate: row.sold_date || null,
    featured: Boolean(row.featured),
    createdAt: row.created_at
  };
}

function mapRequestToRow(r) {
  const encodedReviewNote = (r.status === "pending" && r.passwordHash && !r.reviewNote)
    ? `__PW__:${r.passwordHash}`
    : (String(r.reviewNote || "").startsWith("__PW__:") ? "" : (r.reviewNote || ""));
  return {
    id: r.id,
    name: r.name,
    owner: r.owner,
    phone: r.phone,
    whatsapp: r.whatsapp,
    email: r.email,
    country_name: r.countryName || "",
    city: r.city || "",
    location: r.location || "",
    country: r.country || "US",
    address: r.address || "",
    license: r.license || "",
    avatar: r.avatar || "",
    description: r.description || "",
    status: r.status || "pending",
    review_note: encodedReviewNote,
    submitted_at: r.submittedAt || new Date().toISOString(),
    reviewed_at: r.reviewedAt || null
  };
}

function mapRowToRequest(row) {
  const rawNote = String(row.review_note || "");
  const extractedPw = rawNote.startsWith("__PW__:") ? rawNote.slice(7) : "";
  const cleanNote = rawNote.startsWith("__PW__:") ? "" : rawNote;
  return {
    id: row.id,
    name: row.name,
    owner: row.owner,
    phone: row.phone,
    whatsapp: row.whatsapp,
    email: row.email,
    passwordHash: row.password_hash || extractedPw || "",
    countryName: row.country_name || "",
    city: row.city || "",
    location: row.location || "",
    country: row.country || "US",
    address: row.address || "",
    license: row.license || "",
    avatar: row.avatar || "",
    description: row.description || "",
    status: row.status || "pending",
    reviewNote: cleanNote,
    submittedAt: row.submitted_at,
    reviewedAt: row.reviewed_at
  };
}

function mapBuyerToRow(b) {
  return {
    id: b.id,
    auth_user_id: b.authUserId || null,
    full_name: b.fullName,
    username: b.username,
    dob: b.dob || "",
    id_number: b.idNumber || "",
    email: b.email,
    phone: b.phone,
    whatsapp: b.whatsapp,
    country: b.country,
    city: b.city,
    postal_code: b.postalCode || "",
    address: b.address,
    preferred_currency: b.preferredCurrency || "USD",
    budget_range: b.budgetRange || "",
    preferred_vehicle_type: b.preferredVehicleType || "",
    payment_method: b.paymentMethod || "",
    avatar: b.avatar || "",
    verified_buyer: b.verifiedBuyer !== false
  };
}

function mapRowToBuyer(row) {
  return {
    id: row.id,
    authUserId: row.auth_user_id || null,
    fullName: row.full_name,
    username: row.username,
    dob: row.dob || "",
    idNumber: row.id_number || "",
    email: row.email,
    phone: row.phone,
    whatsapp: row.whatsapp,
    country: row.country,
    city: row.city,
    postalCode: row.postal_code || "",
    address: row.address,
    preferredCurrency: row.preferred_currency || "USD",
    budgetRange: row.budget_range || "",
    preferredVehicleType: row.preferred_vehicle_type || "",
    paymentMethod: row.payment_method || "",
    avatar: row.avatar || "",
    verifiedBuyer: Boolean(row.verified_buyer),
    createdAt: row.created_at || new Date().toISOString()
  };
}

function mapBlogToRow(b) {
  return {
    id: b.id,
    title: b.title,
    category: b.category,
    author: b.author,
    car_tag: b.carTag || "",
    read_time: b.readTime || "4 min read",
    published_date: b.publishedDate || "",
    image: b.image || "",
    excerpt: b.excerpt || "",
    content: b.content || ""
  };
}

function mapRowToBlog(row) {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    author: row.author,
    carTag: row.car_tag || "",
    readTime: row.read_time || "4 min read",
    publishedDate: row.published_date || "",
    image: row.image || "",
    excerpt: row.excerpt || "",
    content: row.content || ""
  };
}

function mapPartToRow(p) {
  const cleanDesc = String(p.description || "").replace(/\n*__PART_META__:[\s\S]*$/, "").trim();
  const meta = {
    sellerId: p.sellerId || "",
    sellerName: p.sellerName || "Official Parts Partner",
    sellerPhone: p.sellerPhone || "",
    sellerWhatsapp: p.sellerWhatsapp || "",
    verifiedSeller: Boolean(p.verifiedSeller),
    vehicleType: p.vehicleType || "Car & SUV",
    make: p.make || "",
    model: p.model || "",
    yearFrom: Number(p.yearFrom || 2005),
    yearTo: Number(p.yearTo || 2026),
    condition: p.condition || "Genuine OEM",
    city: p.city || "",
    images: Array.isArray(p.images) ? p.images : (p.image ? [p.image] : []),
    warranty: p.warranty || "1 Year Genuine Warranty",
    returnPolicy: p.returnPolicy || "7-Day Escrow Protected Return",
    moderationStatus: p.moderationStatus || "approved",
    moderationReasons: Array.isArray(p.moderationReasons) ? p.moderationReasons : [],
    featured: Boolean(p.featured),
    rating: Number(p.rating || 5.0),
    reviewsCount: Number(p.reviewsCount || 0),
    createdAt: p.createdAt || new Date().toISOString()
  };
  return {
    id: p.id,
    name: p.name,
    category: p.category || "Engine & Mechanical",
    part_number: p.partNumber || "",
    compatibility: p.compatibility || "",
    price: Number(p.price || 0),
    country: p.country || "PK",
    stock: Number(p.inStock !== undefined ? p.inStock : (p.stock !== undefined ? p.stock : 1)),
    image: p.image || "",
    description: `${cleanDesc}\n\n__PART_META__:${JSON.stringify(meta)}`
  };
}

function mapRowToPart(row) {
  const rawDesc = String(row.description || "");
  const splitIdx = rawDesc.indexOf("__PART_META__:");
  const cleanDesc = splitIdx >= 0 ? rawDesc.slice(0, splitIdx).trim() : rawDesc;
  let meta = {};
  if (splitIdx >= 0) {
    try {
      meta = JSON.parse(rawDesc.slice(splitIdx + "__PART_META__:".length)) || {};
    } catch {
      meta = {};
    }
  }
  const stockCount = Number(row.stock !== undefined ? row.stock : 1);
  const heroImg = row.image || (Array.isArray(meta.images) && meta.images[0]) || "https://images.unsplash.com/photo-1580273916550-e323be2ae537?auto=format&fit=crop&w=800&q=80";
  return {
    id: row.id,
    sellerId: meta.sellerId || row.seller_id || "",
    sellerName: meta.sellerName || row.seller_name || "Official Verified Seller",
    sellerPhone: meta.sellerPhone || row.seller_phone || "",
    sellerWhatsapp: meta.sellerWhatsapp || row.seller_whatsapp || "",
    verifiedSeller: meta.verifiedSeller !== undefined ? Boolean(meta.verifiedSeller) : Boolean(row.verified_seller),
    vehicleType: meta.vehicleType || row.vehicle_type || "Car & SUV",
    make: meta.make || row.make || "",
    model: meta.model || row.model || "",
    yearFrom: Number(meta.yearFrom || row.year_from || 2005),
    yearTo: Number(meta.yearTo || row.year_to || 2026),
    condition: meta.condition || row.condition || "Genuine OEM",
    name: row.name,
    category: row.category || "Engine & Mechanical",
    partNumber: row.part_number || "",
    compatibility: row.compatibility || "",
    price: Number(row.price || 0),
    country: row.country || "PK",
    city: meta.city || row.city || "",
    stock: stockCount,
    inStock: stockCount,
    image: heroImg,
    images: Array.isArray(meta.images) && meta.images.length ? meta.images : [heroImg],
    description: cleanDesc,
    warranty: meta.warranty || row.warranty || "1 Year Genuine Warranty",
    returnPolicy: meta.returnPolicy || row.return_policy || "7-Day Escrow Protected Return",
    moderationStatus: meta.moderationStatus || row.moderation_status || "approved",
    moderationReasons: Array.isArray(meta.moderationReasons) ? meta.moderationReasons : [],
    featured: Boolean(meta.featured || row.featured),
    rating: Number(meta.rating || row.rating || 5.0),
    reviewsCount: Number(meta.reviewsCount || row.reviews_count || 0),
    createdAt: meta.createdAt || row.created_at || new Date().toISOString()
  };
}

function mapInquiryToRow(i) {
  return {
    id: i.id,
    car_id: i.carId || null,
    dealer_id: i.dealerId || null,
    car_name: i.carName || "",
    customer_name: i.customerName,
    customer_email: i.customerEmail,
    customer_phone: i.customerPhone,
    type: i.type || "Check Availability",
    message: i.message || "",
    status: i.status || "New"
  };
}

function mapShowroomOwnerToRow(s) {
  return {
    id: s.id,
    showroom_name: s.showroomName,
    owner_name: s.ownerName,
    city: s.city,
    category: s.category || "Car Showroom",
    phone: s.phone,
    email: s.email,
    location: s.location,
    status: s.status || "Active",
    is_sample: Boolean(s.isSample)
  };
}

function mapRowToShowroomOwner(row) {
  return {
    id: row.id,
    showroomName: row.showroom_name,
    ownerName: row.owner_name,
    city: row.city,
    category: row.category || "Car Showroom",
    phone: row.phone,
    email: row.email,
    location: row.location,
    status: row.status || "Active",
    isSample: Boolean(row.is_sample)
  };
}

async function sbLoadPkShowroomOwners() {
  if (!supabaseClient) initSupabaseClient();
  if (!supabaseClient) return null;
  try {
    const { data, error } = await supabaseClient
      .from("showroom_owners_pk")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) return null;
    return Array.isArray(data) ? data.map(mapRowToShowroomOwner) : null;
  } catch {
    return null;
  }
}

async function seedInitialCloudDataIfEmpty() {
  if (!supabaseClient) return false;
  try {
    if (appState.dealers?.length) {
      await sbUpsertRecord("dealers", appState.dealers.map(mapDealerToRow));
    }
    if (appState.blogs?.length) {
      await supabaseClient.from("blogs").upsert(appState.blogs.map(mapBlogToRow), { onConflict: "id" });
    }
    if (appState.inquiries?.length) {
      await supabaseClient.from("inquiries").upsert(appState.inquiries.map(mapInquiryToRow), { onConflict: "id" });
    }
    return true;
  } catch (err) {
    console.warn("Initial Supabase seed skipped:", err);
    return false;
  }
}

async function syncFromSupabase() {
  if (!supabaseClient) initSupabaseClient();
  if (!supabaseClient) return false;

  supabaseSyncState.lastCheckedAt = new Date().toLocaleTimeString();

  try {
    const [dealersRes, carsRes, reqRes, blogsRes, partsRes, inqRes, buyersRes] = await Promise.all([
      supabaseClient.from("dealers").select("*"),
      supabaseClient.from("cars").select("*").eq("status", "active").order("created_at", { ascending: false }),
      supabaseClient.from("dealer_requests").select("*").order("submitted_at", { ascending: false }),
      supabaseClient.from("blogs").select("*"),
      supabaseClient.from("spare_parts").select("*"),
      supabaseClient.from("inquiries").select("*").order("created_at", { ascending: false }),
      supabaseClient.from("buyer_profiles").select("*").order("created_at", { ascending: false })
    ]);

    const firstErr = dealersRes.error || carsRes.error || reqRes.error;
    if (firstErr) {
      console.error("Supabase sync error:", firstErr);
      supabaseSyncState.connected = true;
      supabaseSyncState.schemaReady = false;
      supabaseSyncState.lastMessage = `Connected to Supabase, waiting for SQL tables (${firstErr.code || firstErr.message}).`;
      renderSupabaseStatusUI();
      return false;
    }

    supabaseSyncState.connected = true;
    supabaseSyncState.schemaReady = true;

    if ((dealersRes.data?.length || 0) === 0 && (carsRes.data?.length || 0) === 0) {
      await seedInitialCloudDataIfEmpty();
      supabaseSyncState.lastMessage = `Cloud DB initialized (${appState.dealers.length} dealers, 0 cars, ${reqRes.data?.length || 0} requests)`;
    } else {
      supabaseSyncState.lastMessage = `Live Sync Ready (${dealersRes.data?.length || 0} dealers, ${carsRes.data?.length || 0} active cars, ${reqRes.data?.length || 0} requests)`;
    }

    if (dealersRes.data && dealersRes.data.length > 0) {
      const existingDealers = new Map((appState.dealers || []).map(d => [d.id, d]));
      const cloudDealers = dealersRes.data.map(row => {
        const mapped = mapRowToDealer(row);
        const prev = existingDealers.get(mapped.id);
        if (prev && prev.passwordHash && !mapped.passwordHash) mapped.passwordHash = prev.passwordHash;
        return mapped;
      });
      const cloudDealerIds = new Set(cloudDealers.map(d => d.id));
      const localOnlyDealers = (appState.dealers || []).filter(d => !cloudDealerIds.has(d.id));
      appState.dealers = [...cloudDealers, ...localOnlyDealers];
    }
    if (Array.isArray(carsRes.data)) {
      appState.cars = carsRes.data.map(mapRowToCar);
    }
    if (reqRes.data && reqRes.data.length > 0) {
      const existingReqs = new Map((appState.dealerRequests || []).map(r => [r.id, r]));
      const cloudReqs = reqRes.data.map(row => {
        const mapped = mapRowToRequest(row);
        const prev = existingReqs.get(mapped.id);
        if (prev) {
          if (prev.passwordHash && !mapped.passwordHash) mapped.passwordHash = prev.passwordHash;
          if (prev.applicationId) mapped.applicationId = prev.applicationId;
          if (prev.sellerType) mapped.sellerType = prev.sellerType;
          if (prev.fatherName) mapped.fatherName = prev.fatherName;
          if (prev.cnicMasked) mapped.cnicMasked = prev.cnicMasked;
          if (prev.otpVerified) mapped.otpVerified = prev.otpVerified;
          if (prev.documents) mapped.documents = prev.documents;
        }
        return mapped;
      });
      const localOnly = (appState.dealerRequests || []).filter(lr => !reqRes.data.some(sr => sr.id === lr.id));
      appState.dealerRequests = [...cloudReqs, ...localOnly];
    }
    if (blogsRes.data && blogsRes.data.length > 0) {
      appState.blogs = blogsRes.data.map(mapRowToBlog);
    }
    let cloudItemOverrides = [];
    const deletedPartIds = new Set();

    if (inqRes.data && inqRes.data.length > 0) {
      const carInqs = [];
      const cloudSellers = [];
      const cloudOrders = [];
      const cloudReports = [];
      const cloudReviews = [];
      const cloudAuditLogs = [];
      const cloudDigitalApps = [];
      let cloudGlobalEscrowCfg = null;

      const deletedRecordIds = new Set();

      inqRes.data.forEach(row => {
        const t = String(row.type || "");
        if (t === "__DIGITAL_APP__") {
          try {
            const obj = JSON.parse(row.message || "{}");
            const k = obj?.applicationId || obj?.id;
            if (k && !cloudDigitalApps.some(x => (x.applicationId || x.id) === k)) cloudDigitalApps.push(obj);
          } catch {}
        } else if (t === "__PARTS_SELLER__") {
          try { const obj = JSON.parse(row.message || "{}"); if (obj?.id && !cloudSellers.some(x => x.id === obj.id)) cloudSellers.push(obj); } catch {}
        } else if (t === "__PARTS_ORDER__") {
          try { const obj = JSON.parse(row.message || "{}"); if (obj?.id && !cloudOrders.some(x => x.id === obj.id)) cloudOrders.push(obj); } catch {}
        } else if (t === "__PARTS_REPORT__") {
          try { const obj = JSON.parse(row.message || "{}"); if (obj?.id && !cloudReports.some(x => x.id === obj.id)) cloudReports.push(obj); } catch {}
        } else if (t === "__PARTS_REVIEW__") {
          try { const obj = JSON.parse(row.message || "{}"); if (obj?.id && !cloudReviews.some(x => x.id === obj.id)) cloudReviews.push(obj); } catch {}
        } else if (t === "__PARTS_DELETED__") {
          try { const obj = JSON.parse(row.message || "{}"); if (obj?.id) deletedRecordIds.add(obj.id); } catch {}
        } else if (t === "__PARTS_ITEM__") {
          try { const obj = JSON.parse(row.message || "{}"); if (obj?.id && !cloudItemOverrides.some(x => x.id === obj.id)) cloudItemOverrides.push(obj); } catch {}
        } else if (t === "__PARTS_ITEM_DELETED__") {
          try { const obj = JSON.parse(row.message || "{}"); if (obj?.id) deletedPartIds.add(obj.id); } catch {}
        } else if (t === "__GLOBAL_ESCROW_CONFIG__") {
          try { if (!cloudGlobalEscrowCfg) cloudGlobalEscrowCfg = JSON.parse(row.message || "{}"); } catch {}
        } else if (t === "__GLOBAL_AUDIT_LOG__") {
          try { const obj = JSON.parse(row.message || "{}"); if (obj?.id) cloudAuditLogs.push(obj); } catch {}
        } else {
          carInqs.push({
            id: row.id,
            carId: row.car_id,
            dealerId: row.dealer_id,
            carName: row.car_name,
            customerName: row.customer_name,
            customerEmail: row.customer_email,
            customerPhone: row.customer_phone,
            type: row.type,
            message: row.message,
            status: row.status,
            createdAt: row.created_at
          });
        }
      });

      appState.inquiries = carInqs;
      if (typeof appState !== "undefined") {
        if (cloudSellers.length) {
          const filteredCloud = cloudSellers.filter(s => !deletedRecordIds.has(s.id));
          const cloudIds = new Set(filteredCloud.map(s => s.id));
          const seedSellers = (typeof INITIAL_PART_SELLERS !== "undefined" ? INITIAL_PART_SELLERS : []).filter(s => !cloudIds.has(s.id) && !deletedRecordIds.has(s.id));
          const localOnly = (appState.partSellers || []).filter(s => !cloudIds.has(s.id) && !seedSellers.some(sd => sd.id === s.id) && !deletedRecordIds.has(s.id));
          appState.partSellers = [...filteredCloud, ...localOnly, ...seedSellers];
        }
        if (cloudOrders.length || deletedRecordIds.size) {
          const filteredCloud = cloudOrders.filter(o => !deletedRecordIds.has(o.id));
          const cloudIds = new Set(filteredCloud.map(o => o.id));
          const localOnly = (appState.partOrders || []).filter(o => !cloudIds.has(o.id) && !deletedRecordIds.has(o.id));
          appState.partOrders = [...filteredCloud, ...localOnly];
        }
        if (cloudReports.length) {
          const filteredCloud = cloudReports.filter(r => !deletedRecordIds.has(r.id));
          const cloudIds = new Set(filteredCloud.map(r => r.id));
          const localOnly = (appState.partReports || []).filter(r => !cloudIds.has(r.id) && !deletedRecordIds.has(r.id));
          appState.partReports = [...filteredCloud, ...localOnly];
        }
        if (cloudReviews.length) {
          const cloudIds = new Set(cloudReviews.map(r => r.id));
          const localOnly = (appState.partReviews || []).filter(r => !cloudIds.has(r.id));
          appState.partReviews = [...cloudReviews, ...localOnly];
        }
        if (cloudDigitalApps.length) {
          const activeApps = cloudDigitalApps.filter(a => !deletedRecordIds.has(a.applicationId || a.id));
          const appIds = new Set(activeApps.map(a => a.applicationId || a.id));
          const localApps = (appState.digitalApplications || []).filter(a => !appIds.has(a.applicationId || a.id) && !deletedRecordIds.has(a.applicationId || a.id));
          appState.digitalApplications = [...activeApps, ...localApps];

          // Enrich matching vehicle seller requests with KYC, Seller Type, CNIC masked & uploaded docs
          const byId = new Map(activeApps.map(a => [a.applicationId || a.id, a]));
          const byEmail = new Map(activeApps.filter(a => a.kind === 'vehicle_seller' && a.email).map(a => [a.email.toLowerCase(), a]));
          appState.dealerRequests = (appState.dealerRequests || []).map(req => {
            const match = byId.get(req.applicationId || req.id) || (req.email ? byEmail.get(req.email.toLowerCase()) : null);
            if (!match) return req;
            return {
              ...req,
              applicationId: match.applicationId || req.applicationId || req.id,
              sellerType: match.sellerType || req.sellerType,
              fatherName: match.fatherName || req.fatherName,
              cnicMasked: match.cnicMasked || req.cnicMasked,
              otpVerified: Boolean(match.otpVerified || req.otpVerified),
              documents: match.documents || req.documents
            };
          });
        }
        if (cloudAuditLogs.length) {
          appState.globalAuditLogs = cloudAuditLogs;
        }
        if (cloudGlobalEscrowCfg && typeof cloudGlobalEscrowCfg === "object") {
          appState.globalCountryOverrides = cloudGlobalEscrowCfg.overrides || {};
        }
      }
    }

    // Merge spare_parts table + __PARTS_ITEM__ overrides + clean INITIAL_PARTS without deleted IDs
    {
      const mergedMap = new Map();
      const seedList = typeof INITIAL_PARTS !== "undefined" ? INITIAL_PARTS : [];
      const legacyOldIds = new Set(["part-5", "part-6", "part-7", "part-8", "part-9", "part-10", "part-11"]);
      seedList.forEach(p => { if (p?.id && !deletedPartIds.has(p.id)) mergedMap.set(p.id, p); });
      if (Array.isArray(partsRes.data)) {
        partsRes.data.map(mapRowToPart).forEach(p => {
          if (!p?.id || deletedPartIds.has(p.id)) return;
          if (legacyOldIds.has(p.id) && !p.make) return;
          const base = mergedMap.get(p.id);
          if (base && !p.make) {
            mergedMap.set(p.id, { ...base, ...p, make: base.make, model: base.model, city: base.city, vehicleType: base.vehicleType, sellerId: p.sellerId || base.sellerId, sellerName: p.sellerName || base.sellerName, verifiedSeller: base.verifiedSeller, featured: base.featured });
          } else {
            mergedMap.set(p.id, p);
          }
        });
      }
      cloudItemOverrides.forEach(p => { if (p?.id && !deletedPartIds.has(p.id)) mergedMap.set(p.id, p); });
      if (mergedMap.size > 0) {
        appState.parts = Array.from(mergedMap.values());
      }
    }
    if (buyersRes.data && buyersRes.data.length > 0) {
      const existingById = new Map((appState.buyers || []).map(b => [b.id, b]));
      const mergedBuyers = buyersRes.data.map(row => {
        const mapped = mapRowToBuyer(row);
        const prev = existingById.get(mapped.id);
        if (prev && prev.password) mapped.password = prev.password;
        return mapped;
      });
      const cloudIds = new Set(mergedBuyers.map(b => b.id));
      const localOnlyBuyers = (appState.buyers || []).filter(b => !cloudIds.has(b.id));
      appState.buyers = [...mergedBuyers, ...localOnlyBuyers];
    }

    saveAllState();
    populateDealerDropdown();
    renderMarketplace();
    renderDealersDirectory();
    renderSpareParts();
    if (typeof renderPartsSellerPortal === "function") renderPartsSellerPortal();
    if (typeof renderAdminPartsHub === "function" && appState.isOwnerAuthenticated) renderAdminPartsHub();
    renderBlogs();
    if (typeof syncShowroomOwnersPkFromCloud === "function" && typeof appState !== "undefined" && appState.isOwnerAuthenticated) {
      syncShowroomOwnersPkFromCloud();
    }
    updateOwnerPendingBadge();
    updateMarketStatusBar();
    renderSupabaseStatusUI();
    if (typeof appState !== "undefined" && appState.isOwnerAuthenticated && typeof renderOwnerConsole === "function") {
      renderOwnerConsole();
    }
    return true;
  } catch (err) {
    supabaseSyncState.lastMessage = `Supabase check fallback: ${err.message}`;
    renderSupabaseStatusUI();
    return false;
  }
}

const KNOWN_MISSING_COLUMNS = {};

function extractMissingColumnFromPgError(err) {
  const msg = String(err?.message || '');
  const m = msg.match(/Could not find the '([^']+)' column/i)
    || msg.match(/column\s+(?:[a-z_]+\.)?"?([a-z_0-9]+)"?\s+does not exist/i);
  return m ? m[1] : null;
}

function stripKnownMissingColumns(table, payload) {
  const missingSet = KNOWN_MISSING_COLUMNS[table];
  const stripRow = (row) => {
    const copy = { ...row };
    if (missingSet) {
      missingSet.forEach((col) => delete copy[col]);
    }
    return copy;
  };
  return Array.isArray(payload) ? payload.map(stripRow) : stripRow(payload);
}

async function sbWriteWithOptionalColumnRetry(runQueryFn, payload, tableName = '') {
  let cleanPayload = tableName
    ? stripKnownMissingColumns(tableName, payload)
    : (Array.isArray(payload) ? payload.map(r => ({ ...r })) : { ...payload });
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await runQueryFn(cleanPayload);
    if (!res?.error) return { ok: true, data: res.data || null };
    const missingCol = extractMissingColumnFromPgError(res.error);
    if (missingCol && (res.error.code === 'PGRST204' || res.error.code === '42703' || res.status === 400)) {
      if (tableName) {
        if (!KNOWN_MISSING_COLUMNS[tableName]) KNOWN_MISSING_COLUMNS[tableName] = new Set();
        KNOWN_MISSING_COLUMNS[tableName].add(missingCol);
      }
      console.warn(`Supabase schema lacks optional column "${missingCol}", retrying without it:`, res.error.message);
      if (Array.isArray(cleanPayload)) {
        cleanPayload = cleanPayload.map(r => { const copy = { ...r }; delete copy[missingCol]; return copy; });
      } else {
        delete cleanPayload[missingCol];
      }
      continue;
    }
    return { ok: false, error: res.error };
  }
  return { ok: false, error: { message: 'Exceeded schema column retry attempts.' } };
}

async function sbUpsertRecord(table, payload) {
  if (!supabaseClient) initSupabaseClient();
  if (!supabaseClient) return { ok: false, error: "Supabase client unavailable" };
  try {
    const result = await sbWriteWithOptionalColumnRetry(
      (body) => supabaseClient.from(table).upsert(body, { onConflict: "id" }),
      payload,
      table
    );
    if (!result.ok) {
      console.error(`Supabase upsert (${table}) error:`, result.error);
      return { ok: false, error: result.error?.message || "Upsert failed" };
    }
    supabaseSyncState.connected = true;
    supabaseSyncState.schemaReady = true;
    return { ok: true };
  } catch (err) {
    console.error(`Supabase upsert (${table}) exception:`, err);
    return { ok: false, error: err.message };
  }
}

async function sbDeleteRecord(table, id) {
  if (!supabaseClient) initSupabaseClient();
  if (!supabaseClient) return { ok: false, error: "Supabase client unavailable" };
  try {
    const { error } = await supabaseClient.from(table).delete().eq("id", id);
    if (error) {
      console.error(`Supabase delete (${table}) error:`, error);
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err) {
    console.error(`Supabase delete (${table}) exception:`, err);
    return { ok: false, error: err.message };
  }
}

async function sbSaveSparePart(part) {
  if (!part || !part.id) return { ok: false, error: "Invalid spare part." };
  try {
    const res = await fetch("/api/spare-parts", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ action: "save-part", part, row: mapPartToRow(part) })
    });
    if (res.ok) return await res.json().catch(() => ({ ok: true }));
  } catch {}
  return await sbSavePartsMarketplaceRecord("ITEM", part);
}

async function sbDeleteSparePart(partId) {
  if (!partId) return { ok: false };
  try {
    const res = await fetch("/api/spare-parts", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ action: "delete-part", partId })
    });
    if (res.ok) return await res.json().catch(() => ({ ok: true }));
  } catch {}
  return await sbSavePartsMarketplaceRecord("ITEM_DELETED", { id: partId, deletedAt: new Date().toISOString() });
}

async function sbSavePartsMarketplaceRecord(kind, record) {
  if (!record || !record.id) return { ok: false, error: "Invalid parts marketplace record." };
  const typeTag = `__PARTS_${String(kind || "ITEM").toUpperCase()}__`;
  const rowPayload = {
    id: record.id,
    car_id: null,
    dealer_id: null,
    car_name: String(record.trackingCode || record.targetName || record.businessType || record.partId || "Spare Parts Marketplace").slice(0, 140),
    customer_name: String(record.businessName || record.customerName || record.reporterName || record.buyerName || "Parts User").slice(0, 120),
    customer_email: String(record.email || record.customerEmail || record.reporterEmail || "").slice(0, 140),
    customer_phone: String(record.phone || record.customerPhone || "").slice(0, 60),
    type: typeTag,
    message: JSON.stringify(record),
    status: String(record.status || record.orderStatus || "active").slice(0, 60)
  };
  try {
    const res = await fetch("/api/spare-parts", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ action: "save-record", row: rowPayload })
    });
    if (res.ok) return await res.json().catch(() => ({ ok: true }));
  } catch {}
  return await sbUpsertRecord("inquiries", {
    ...rowPayload,
    id: `${String(record.id).slice(0, 72)}--rev-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`
  });
}

async function sbDeletePartsMarketplaceRecord(id) {
  if (!id) return { ok: false };
  return await sbSavePartsMarketplaceRecord("DELETED", { id, deletedAt: new Date().toISOString() });
}

async function compressImageForFallback(fileOrDataUri, maxWidth = 960, quality = 0.72) {
  return new Promise((resolve) => {
    try {
      const img = new Image();
      let tempBlobUrl = '';
      img.onload = () => {
        try {
          const scale = img.width > maxWidth ? (maxWidth / img.width) : 1;
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          resolve(dataUrl);
        } catch {
          resolve('');
        } finally {
          if (tempBlobUrl) try { URL.revokeObjectURL(tempBlobUrl); } catch {}
        }
      };
      img.onerror = () => {
        if (tempBlobUrl) try { URL.revokeObjectURL(tempBlobUrl); } catch {}
        resolve('');
      };
      if (typeof File !== 'undefined' && fileOrDataUri instanceof File) {
        tempBlobUrl = URL.createObjectURL(fileOrDataUri);
        img.src = tempBlobUrl;
      } else if (typeof fileOrDataUri === 'string') {
        img.src = fileOrDataUri;
      } else {
        resolve('');
      }
    } catch {
      resolve('');
    }
  });
}

async function sbUploadCarImageToStorage(fileOrDataUri, dealerId, fileNameHint = "car-photo.jpg") {
  if (!supabaseClient) initSupabaseClient();
  if (!supabaseClient || !supabaseClient.storage) {
    const fallbackUrl = await compressImageForFallback(fileOrDataUri);
    if (fallbackUrl) return { ok: true, publicUrl: fallbackUrl, fallbackMode: 'compressed-inline' };
    const errMsg = "Supabase Storage client is unavailable.";
    console.error(errMsg);
    return { ok: false, error: errMsg };
  }

  try {
    let blob = null;
    let contentType = "image/jpeg";
    let ext = "jpg";

    if (typeof File !== "undefined" && fileOrDataUri instanceof File) {
      blob = fileOrDataUri;
      contentType = fileOrDataUri.type || "image/jpeg";
      ext = (fileOrDataUri.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    } else if (typeof fileOrDataUri === "string" && fileOrDataUri.startsWith("data:image/")) {
      const match = fileOrDataUri.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (!match) {
        return { ok: false, error: "Invalid image data format." };
      }
      contentType = match[1];
      ext = contentType.includes("png") ? "png" : contentType.includes("webp") ? "webp" : "jpg";
      const byteStr = atob(match[2]);
      const bytes = new Uint8Array(byteStr.length);
      for (let i = 0; i < byteStr.length; i++) bytes[i] = byteStr.charCodeAt(i);
      blob = new Blob([bytes], { type: contentType });
    } else {
      return { ok: false, error: "Unsupported local image format; upload an image file or provide an HTTPS URL." };
    }

    const safeDealer = String(dealerId || "dealer").replace(/[^a-zA-Z0-9_-]/g, "_");
    const safeHint = String(fileNameHint || "car").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 32);
    const objectPath = `${safeDealer}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${safeHint}.${ext}`;

    const { error: uploadErr } = await supabaseClient.storage
      .from("car-images")
      .upload(objectPath, blob, { contentType, upsert: true });

    if (!uploadErr) {
      const { data: pubData } = supabaseClient.storage.from("car-images").getPublicUrl(objectPath);
      const publicUrl = pubData?.publicUrl || "";
      if (publicUrl && /^https?:\/\//i.test(publicUrl)) {
        return { ok: true, publicUrl };
      }
    }

    console.warn("Supabase Storage upload unavailable ('car-images'), attempting server upload / compressed fallback:", uploadErr?.message);
    const compressed = await compressImageForFallback(fileOrDataUri, 1080, 0.74);
    if (compressed) {
      try {
        const apiRes = await fetch('/api/upload-car-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dataUri: compressed, dealerId: safeDealer, fileName: safeHint })
        });
        const apiData = await apiRes.json().catch(() => ({}));
        if (apiRes.ok && apiData?.ok && apiData.publicUrl) {
          return { ok: true, publicUrl: apiData.publicUrl };
        }
      } catch {
        // serverless upload unavailable, use compressed inline image below
      }
      return { ok: true, publicUrl: compressed, fallbackMode: 'compressed-inline' };
    }

    return { ok: false, error: uploadErr?.message || "Storage upload failed" };
  } catch (err) {
    console.error("Supabase Storage upload exception:", err);
    const compressed = await compressImageForFallback(fileOrDataUri, 960, 0.7);
    if (compressed) return { ok: true, publicUrl: compressed, fallbackMode: 'compressed-inline' };
    return { ok: false, error: err?.message || "Storage upload failed" };
  }
}

async function sbEnsureDealerExistsInDb(dealer) {
  if (!supabaseClient) initSupabaseClient();
  if (!supabaseClient || !dealer?.id) return { ok: false, error: "Missing dealer record." };
  try {
    const { data: existing, error: selErr } = await supabaseClient
      .from("dealers")
      .select("id")
      .eq("id", dealer.id)
      .maybeSingle();

    if (selErr) {
      console.error("Supabase dealer lookup error:", selErr);
    }
    if (existing?.id) return { ok: true };

    const insRes = await sbUpsertRecord("dealers", mapDealerToRow(dealer));
    if (!insRes.ok) {
      console.error("Failed to ensure dealer row exists in Supabase:", insRes.error);
      return insRes;
    }
    return { ok: true };
  } catch (err) {
    console.error("sbEnsureDealerExistsInDb exception:", err);
    return { ok: false, error: err?.message || "Failed to verify dealer row" };
  }
}

async function sbInsertOrUpdateCar(carData, isEdit = false) {
  if (!supabaseClient) initSupabaseClient();
  if (!supabaseClient) return { ok: false, error: "Supabase client unavailable." };

  const rowPayload = mapCarToRow(carData);
  try {
    const result = await sbWriteWithOptionalColumnRetry(
      (body) => {
        if (isEdit) {
          const { id, created_at, ...updateFields } = body;
          return supabaseClient.from("cars").update(updateFields).eq("id", id).select().single();
        }
        return supabaseClient.from("cars").insert([body]).select().single();
      },
      rowPayload,
      "cars"
    );

    if (!result.ok) {
      console.error("Supabase cars INSERT/UPDATE failed:", result.error);
      return { ok: false, error: result.error?.message || "Database write rejected (check RLS policies)." };
    }
    return { ok: true, car: mapRowToCar(result.data) };
  } catch (err) {
    console.error("Supabase cars INSERT/UPDATE exception:", err);
    return { ok: false, error: err?.message || "Database error." };
  }
}

async function sbFetchDealerCars(dealerId) {
  if (!supabaseClient) initSupabaseClient();
  if (!supabaseClient) return { ok: false, cars: [], error: "Supabase client unavailable." };
  if (!dealerId) return { ok: true, cars: [] };
  try {
    const { data, error } = await supabaseClient
      .from("cars")
      .select("*")
      .eq("dealer_id", dealerId)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Supabase SELECT dealer cars error:", error);
      return { ok: false, cars: [], error: error.message };
    }
    return { ok: true, cars: Array.isArray(data) ? data.map(mapRowToCar) : [] };
  } catch (err) {
    console.error("Supabase SELECT dealer cars exception:", err);
    return { ok: false, cars: [], error: err?.message || "Failed to fetch dealer cars." };
  }
}

async function sbFetchPublicActiveCars() {
  if (!supabaseClient) initSupabaseClient();
  if (!supabaseClient) return { ok: false, cars: [], error: "Supabase client unavailable." };
  try {
    const { data, error } = await supabaseClient
      .from("cars")
      .select("*")
      .eq("status", "active")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Supabase SELECT public active cars error:", error);
      return { ok: false, cars: [], error: error.message };
    }
    return { ok: true, cars: Array.isArray(data) ? data.map(mapRowToCar) : [] };
  } catch (err) {
    console.error("Supabase SELECT public active cars exception:", err);
    return { ok: false, cars: [], error: err?.message || "Failed to load vehicles." };
  }
}

async function sbFetchAllCarsForAdmin() {
  if (!supabaseClient) initSupabaseClient();
  if (!supabaseClient) return { ok: false, cars: [], error: "Supabase client unavailable." };
  try {
    const { data, error } = await supabaseClient
      .from("cars")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Supabase SELECT all admin cars error:", error);
      return { ok: false, cars: [], error: error.message };
    }
    return { ok: true, cars: Array.isArray(data) ? data.map(mapRowToCar) : [] };
  } catch (err) {
    console.error("Supabase SELECT all admin cars exception:", err);
    return { ok: false, cars: [], error: err?.message || "Failed to load admin vehicles." };
  }
}

async function sbDeleteDealerCars(dealerId) {
  if (!supabaseClient) initSupabaseClient();
  if (!supabaseClient || !dealerId) return { ok: false, error: "Missing dealer ID." };
  try {
    const { error } = await supabaseClient.from("cars").delete().eq("dealer_id", dealerId);
    if (error) {
      console.error("Supabase DELETE dealer cars error:", error);
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err) {
    console.error("Supabase DELETE dealer cars exception:", err);
    return { ok: false, error: err?.message || "Failed to delete dealer cars." };
  }
}

async function sbSyncBuyerRegistration(buyer, password) {
  if (!supabaseClient) initSupabaseClient();
  if (!supabaseClient) return { ok: false };
  try {
    if (buyer.email && password) {
      const authRes = await supabaseClient.auth.signUp({
        email: buyer.email,
        password: password,
        options: {
          data: {
            full_name: buyer.fullName,
            username: buyer.username
          }
        }
      });
      if (authRes?.data?.user?.id) {
        buyer.authUserId = authRes.data.user.id;
      }
    }
    return await sbUpsertRecord("buyer_profiles", mapBuyerToRow(buyer));
  } catch (err) {
    console.warn("Supabase buyer sync fallback:", err);
    return await sbUpsertRecord("buyer_profiles", mapBuyerToRow(buyer));
  }
}

async function seedDemoDataToSupabase() {
  if (typeof requireOwnerAccess === "function" && !requireOwnerAccess()) return;
  if (!supabaseClient) initSupabaseClient();
  if (!supabaseClient) {
    showToast("Supabase Unavailable", "Supabase client could not initialize.", "error");
    return;
  }

  try {
    const { error: dErr } = await supabaseClient.from("dealers").upsert(appState.dealers.map(mapDealerToRow), { onConflict: "id" });
    if (dErr) {
      showToast("Run SQL Schema First", `Please run supabase-schema.sql in Supabase SQL Editor first (${dErr.message}).`, "error");
      return;
    }
    await supabaseClient.from("cars").upsert(appState.cars.map(mapCarToRow), { onConflict: "id" });
    if (appState.parts?.length) {
      await supabaseClient.from("spare_parts").upsert(appState.parts.map(mapPartToRow), { onConflict: "id" });
    }
    if (appState.dealerRequests?.length) {
      await supabaseClient.from("dealer_requests").upsert(appState.dealerRequests.map(mapRequestToRow), { onConflict: "id" });
    }
    if (appState.blogs?.length) {
      await supabaseClient.from("blogs").upsert(appState.blogs.map(mapBlogToRow), { onConflict: "id" });
    }
    if (appState.inquiries?.length) {
      await supabaseClient.from("inquiries").upsert(appState.inquiries.map(mapInquiryToRow), { onConflict: "id" });
    }
    supabaseSyncState.schemaReady = true;
    supabaseSyncState.lastMessage = "All Marketplace Dealers, Cars, Blogs & Requests synced to Supabase Cloud!";
    renderSupabaseStatusUI();
    showToast("Synced to Supabase!", "All local marketplace data was pushed to your Supabase database.", "success");
  } catch (err) {
    showToast("Sync Error", err.message || "Failed to push demo data.", "error");
  }
}

function renderSupabaseStatusUI() {
  const statusEl = document.getElementById("owner-supabase-status-text");
  const badgeEl = document.getElementById("owner-supabase-badge");
  if (statusEl) statusEl.textContent = supabaseSyncState.lastMessage;
  if (badgeEl) {
    if (supabaseSyncState.schemaReady) {
      badgeEl.className = "px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-black uppercase";
      badgeEl.textContent = "Cloud Sync Active";
    } else if (supabaseSyncState.connected) {
      badgeEl.className = "px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-black uppercase";
      badgeEl.textContent = "Connected (Run Schema SQL)";
    } else {
      badgeEl.className = "px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 text-[10px] font-black uppercase";
      badgeEl.textContent = "Offline / Local Mode";
    }
  }
}
