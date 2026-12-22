"use client";

import * as React from "react";
import {
  Search,
  User,
  Car,
  Phone,
  Wrench,
  Package,
  Loader2,
  History,
  ArrowRight,
  Warehouse,
  CheckCircle,
  ClipboardList,
  Users,
  Plus,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import { useTranslation } from "@/lib/i18n";
import apiClient from "@/lib/api";
import { extractListData } from "@/lib/list-response";
import { resolveCustomerAndCar } from "@/lib/checkout";
import {
  fetchAssignableEmployees,
  fetchEmployeeCarProductivity,
  runIntakeLookup,
  updateInvoiceStatus,
  fetchActiveInvoices,
  type AssignableEmployee,
  type EmployeeCarProductivity,
  type IntakeLookupResponse,
} from "@/lib/reception-api";
import {
  INTAKE_PLACEHOLDER_NAME,
  invoiceNeedsCustomerInfo,
  isIntakePlaceholderPhone,
  isPlaceholderCustomerName,
} from "@/lib/intake-customer";
import {
  fetchVehicleMaintenance,
  updateMaintenanceRules,
} from "@/lib/maintenance-api";
import type {
  Car as CarType,
  Customer,
  Invoice,
  InvoiceFormProduct,
  InvoiceFormService,
  InvoiceStatus,
  Product,
  Service,
} from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/lib/auth";
import {
  IraqiPlateInput,
  IraqiPlateText,
} from "@/components/cars/iraqi-plate-input";
import { isIraqCountry } from "@/lib/iraqi-plates";

type ReceptionJobMeta = { id: string; number: number };

type ReceptionDraft = {
  custPhone: string;
  custName: string;
  matchedCustomer: Customer | null;
  carNumber: string;
  carName: string;
  carModel: string;
  carColor: string;
  mileage: string;
  previousMileage: number | null;
  matchedCar: CarType | null;
  customerCars: CarType[];
  pastInvoices: Invoice[];
  openInvoice: Invoice | null;
  selectedServices: InvoiceFormService[];
  selectedProducts: InvoiceFormProduct[];
  finalPrice: number;
  notes: string;
  assignedEmployeeId: string;
};

function newReceptionJobId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `job_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function emptyReceptionDraft(): ReceptionDraft {
  return {
    custPhone: "",
    custName: "",
    matchedCustomer: null,
    carNumber: "",
    carName: "",
    carModel: "",
    carColor: "",
    mileage: "",
    previousMileage: null,
    matchedCar: null,
    customerCars: [],
    pastInvoices: [],
    openInvoice: null,
    selectedServices: [],
    selectedProducts: [],
    finalPrice: 0,
    notes: "",
    assignedEmployeeId: "",
  };
}

function phoneKey(phone: string) {
  return phone.replace(/\D/g, "").slice(-10);
}

function invoiceToCart(invoice: Invoice): {
  services: InvoiceFormService[];
  products: InvoiceFormProduct[];
} {
  return {
    services: invoice.services.map((s) => ({
      serviceId: s.serviceId,
      serviceName: s.service.name,
      price: Number(s.price),
      minPrice: Number(s.minPrice),
    })),
    products: invoice.products.map((p) => ({
      productId: p.productId,
      productName: p.product.name,
      productPhoto: p.product.photos?.[0],
      quantity: Number(p.quantity),
      unitPrice: Number(p.unitPrice),
      minPrice: Number(p.minPrice),
      unit: p.product.unit,
      unitValue: Number(p.product.unitValue) || 1,
      unitAdjustable: p.product.unitAdjustable || false,
      originalUnitValue: Number(p.product.unitValue) || 1,
      originalPrice: Number(p.unitPrice),
      originalMinPrice: Number(p.minPrice),
    })),
  };
}

export function ReceptionPage() {
  const { t } = useTranslation();
  const { tenant } = useAuth();
  const iraqPlates = isIraqCountry(tenant?.countryCode);

  const [catalogTab, setCatalogTab] = React.useState<"services" | "products">(
    "services",
  );
  const [catalogSearch, setCatalogSearch] = React.useState("");
  const [products, setProducts] = React.useState<Product[]>([]);
  const [services, setServices] = React.useState<Service[]>([]);
  const [isLoadingCatalog, setIsLoadingCatalog] = React.useState(true);

  const [custPhone, setCustPhone] = React.useState("");
  const [custName, setCustName] = React.useState("");
  const [matchedCustomer, setMatchedCustomer] = React.useState<Customer | null>(
    null,
  );
  const [carNumber, setCarNumber] = React.useState("");
  const [carName, setCarName] = React.useState("");
  const [carModel, setCarModel] = React.useState("");
  const [carColor, setCarColor] = React.useState("");
  const [mileage, setMileage] = React.useState("");
  const [previousMileage, setPreviousMileage] = React.useState<number | null>(
    null,
  );
  const [matchedCar, setMatchedCar] = React.useState<CarType | null>(null);
  const [customerCars, setCustomerCars] = React.useState<CarType[]>([]);

  const [pastInvoices, setPastInvoices] = React.useState<Invoice[]>([]);
  const [openInvoice, setOpenInvoice] = React.useState<Invoice | null>(null);
  const [selectedServices, setSelectedServices] = React.useState<
    InvoiceFormService[]
  >([]);
  const [selectedProducts, setSelectedProducts] = React.useState<
    InvoiceFormProduct[]
  >([]);
  const [finalPrice, setFinalPrice] = React.useState(0);
  const [notes, setNotes] = React.useState("");
  const [assignedEmployeeId, setAssignedEmployeeId] = React.useState("");
  const [employees, setEmployees] = React.useState<AssignableEmployee[]>([]);
  const [productivity, setProductivity] =
    React.useState<EmployeeCarProductivity | null>(null);

  const [isLookingUp, setIsLookingUp] = React.useState(false);
  const [isSearchingIntake, setIsSearchingIntake] = React.useState(false);
  const lookupRequestRef = React.useRef(0);
  const [isSaving, setIsSaving] = React.useState(false);
  const [jobSeq, setJobSeq] = React.useState(1);
  const [jobs, setJobs] = React.useState<ReceptionJobMeta[]>(() => [
    { id: "job-1", number: 1 },
  ]);
  const [activeJobId, setActiveJobId] = React.useState("job-1");
  const draftsRef = React.useRef<Record<string, ReceptionDraft>>({});
  const [workshopQueue, setWorkshopQueue] = React.useState<Invoice[]>([]);

  const canWork = Boolean(
    carNumber.trim() || matchedCar || openInvoice,
  );

  const refreshProductivity = React.useCallback(async () => {
    try {
      const data = await fetchEmployeeCarProductivity();
      setProductivity(data);
    } catch {
      // optional panel — ignore if permission missing
    }
  }, []);

  React.useEffect(() => {
    const load = async () => {
      try {
        const [productsRes, servicesRes, staff] = await Promise.all([
          apiClient.get<{ data: Product[] }>("/products?take=500"),
          apiClient.get<{ data: Service[] }>("/services?take=500"),
          fetchAssignableEmployees().catch(() => [] as AssignableEmployee[]),
        ]);
        setProducts(extractListData(productsRes));
        setServices(
          extractListData(servicesRes).filter((s) => s.isActive !== false),
        );
        setEmployees(staff);
        await refreshProductivity();
      } catch {
        toast.error(t.messages.error.fetchFailed);
      } finally {
        setIsLoadingCatalog(false);
      }
    };
    void load();
  }, [t.messages.error.fetchFailed, refreshProductivity]);

  const totalServices = selectedServices.reduce((s, x) => s + x.price, 0);
  const totalProducts = selectedProducts.reduce((s, x) => s + x.unitPrice, 0);
  const totalPrice = totalServices + totalProducts;
  const minPrice =
    selectedServices.reduce((s, x) => s + x.minPrice, 0) +
    selectedProducts.reduce((s, x) => s + x.minPrice, 0);

  React.useEffect(() => {
    setFinalPrice(totalPrice);
  }, [totalPrice]);

  const applyCarFields = React.useCallback((car: CarType) => {
    setMatchedCar(car);
    setCarNumber(car.number);
    setCarName(car.name);
    setCarModel(car.model || "");
    setCarColor(car.color || "");
  }, []);

  const applyLookupResult = React.useCallback(
    (data: IntakeLookupResponse, options?: { silent?: boolean }) => {
      const cars =
        data.cars?.length > 0
          ? data.cars
          : (data.customer?.cars ?? []);

      if (data.customer) {
        setMatchedCustomer(data.customer);
        if (!isPlaceholderCustomerName(data.customer.name)) {
          setCustName(data.customer.name);
        }
        if (!isIntakePlaceholderPhone(data.customer.phone)) {
          setCustPhone(data.customer.phone);
        }
        setCustomerCars(cars);
        if (!options?.silent) {
          toast.success(t.reception.customerLoaded);
        }
      } else {
        setMatchedCustomer(null);
        setCustomerCars([]);
      }

      const car = data.matchedCar;
      if (car) {
        applyCarFields(car);
      } else if (cars.length === 1) {
        applyCarFields(cars[0]);
      }

      setPastInvoices(data.invoices ?? []);
      setOpenInvoice(data.openInvoice ?? null);
      if (data.openInvoice) {
        const cart = invoiceToCart(data.openInvoice);
        setSelectedServices(cart.services);
        setSelectedProducts(cart.products);
        setFinalPrice(Number(data.openInvoice.finalPrice));
        setNotes(data.openInvoice.notes || "");
        setAssignedEmployeeId(
          data.openInvoice.assignedEmployeeId ||
            data.openInvoice.assignedEmployee?.id ||
            "",
        );
        if (!options?.silent) {
          toast.message(t.reception.openJobLoaded);
        }
      }
    },
    [applyCarFields, t.reception.customerLoaded, t.reception.openJobLoaded],
  );

  const performIntakeLookup = React.useCallback(
    async (phone: string, plate: string, options?: { silent?: boolean }) => {
      const phoneDigits = phone.replace(/\D/g, "");
      if (phoneDigits.length < 4 && plate.trim().length < 2) {
        return;
      }

      const requestId = ++lookupRequestRef.current;
      setIsSearchingIntake(true);
      if (!options?.silent) setIsLookingUp(true);

      try {
        const data = await runIntakeLookup(phone, plate);
        if (requestId !== lookupRequestRef.current) return;
        applyLookupResult(data, options);
      } catch (error) {
        if (requestId !== lookupRequestRef.current) return;
        console.error(error);
        if (!options?.silent) {
          toast.error(t.messages.error.fetchFailed);
        }
      } finally {
        if (requestId === lookupRequestRef.current) {
          setIsSearchingIntake(false);
          if (!options?.silent) setIsLookingUp(false);
        }
      }
    },
    [applyLookupResult, t.messages.error.fetchFailed],
  );

  React.useEffect(() => {
    if (
      matchedCustomer &&
      custPhone.trim() &&
      phoneKey(custPhone) !== phoneKey(matchedCustomer.phone) &&
      !isIntakePlaceholderPhone(matchedCustomer.phone)
    ) {
      setMatchedCustomer(null);
      setCustomerCars([]);
    }
  }, [custPhone, matchedCustomer]);

  React.useEffect(() => {
    if (
      matchedCar &&
      carNumber.trim() &&
      carNumber.trim() !== matchedCar.number
    ) {
      setMatchedCar(null);
    }
  }, [carNumber, matchedCar]);

  const parseMileageInput = (): number | undefined => {
    const raw = mileage.trim();
    if (!raw) return undefined;
    const value = Number(raw.replace(/,/g, ""));
    if (!Number.isFinite(value) || value < 0 || !Number.isInteger(value)) {
      return undefined;
    }
    return value;
  };

  React.useEffect(() => {
    if (!matchedCar?.id) {
      setPreviousMileage(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const record = await fetchVehicleMaintenance(matchedCar.id);
        if (cancelled) return;
        const last =
          record.currentMileage ?? record.lastServiceMileage ?? null;
        setPreviousMileage(last);
        setMileage((current) =>
          current.trim() ? current : last != null ? String(last) : "",
        );
      } catch {
        if (!cancelled) setPreviousMileage(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [matchedCar?.id]);

  const handleSelectCar = (car: CarType) => {
    applyCarFields(car);
    void performIntakeLookup(custPhone.trim(), car.number, { silent: true });
  };

  const saveMileageForCar = async (carId: string) => {
    const km = parseMileageInput();
    if (km === undefined) return;
    await updateMaintenanceRules(carId, { currentMileage: km });
  };

  const handleLookup = async () => {
    const phoneDigits = custPhone.trim().replace(/\D/g, "");
    if (phoneDigits.length < 4 && carNumber.trim().length < 2) {
      toast.error(t.reception.needPhoneMin);
      return;
    }
    setIsLookingUp(true);
    try {
      await performIntakeLookup(custPhone.trim(), carNumber.trim());
      toast.success(t.reception.lookupDone);
    } finally {
      setIsLookingUp(false);
    }
  };

  const captureDraft = (): ReceptionDraft => ({
    custPhone,
    custName,
    matchedCustomer,
    carNumber,
    carName,
    carModel,
    carColor,
    mileage,
    previousMileage,
    matchedCar,
    customerCars,
    pastInvoices,
    openInvoice,
    selectedServices,
    selectedProducts,
    finalPrice,
    notes,
    assignedEmployeeId,
  });

  const restoreDraft = (draft: ReceptionDraft) => {
    setCustPhone(draft.custPhone);
    setCustName(draft.custName);
    setMatchedCustomer(draft.matchedCustomer);
    setCarNumber(draft.carNumber);
    setCarName(draft.carName);
    setCarModel(draft.carModel);
    setCarColor(draft.carColor);
    setMileage(draft.mileage);
    setPreviousMileage(draft.previousMileage);
    setMatchedCar(draft.matchedCar);
    setCustomerCars(draft.customerCars);
    setPastInvoices(draft.pastInvoices);
    setOpenInvoice(draft.openInvoice);
    setSelectedServices(draft.selectedServices);
    setSelectedProducts(draft.selectedProducts);
    setFinalPrice(draft.finalPrice);
    setNotes(draft.notes);
    setAssignedEmployeeId(draft.assignedEmployeeId);
  };

  const persistActiveJob = () => {
    draftsRef.current[activeJobId] = captureDraft();
  };

  const switchJob = (id: string) => {
    if (id === activeJobId) return;
    persistActiveJob();
    restoreDraft(draftsRef.current[id] ?? emptyReceptionDraft());
    setActiveJobId(id);
  };

  const addJob = () => {
    persistActiveJob();
    const nextNum = jobSeq + 1;
    const id = newReceptionJobId();
    setJobSeq(nextNum);
    setJobs((prev) => [...prev, { id, number: nextNum }]);
    draftsRef.current[id] = emptyReceptionDraft();
    restoreDraft(emptyReceptionDraft());
    setActiveJobId(id);
    toast.message(t.reception.newCarTab.replace("{n}", String(nextNum)));
  };

  const closeJob = (id: string) => {
    setJobs((prev) => {
      if (prev.length <= 1) {
        const freshId = newReceptionJobId();
        const nextNum = jobSeq + 1;
        setJobSeq(nextNum);
        draftsRef.current = { [freshId]: emptyReceptionDraft() };
        restoreDraft(emptyReceptionDraft());
        setActiveJobId(freshId);
        return [{ id: freshId, number: nextNum }];
      }
      const next = prev.filter((job) => job.id !== id);
      delete draftsRef.current[id];
      if (activeJobId === id) {
        const fallback = next[0]!;
        restoreDraft(draftsRef.current[fallback.id] ?? emptyReceptionDraft());
        setActiveJobId(fallback.id);
      }
      return next;
    });
  };

  const refreshWorkshopQueue = React.useCallback(async () => {
    try {
      const list = await fetchActiveInvoices();
      setWorkshopQueue(list.filter((inv) => inv.car?.number !== "POS"));
    } catch {
      // optional queue
    }
  }, []);

  React.useEffect(() => {
    void refreshWorkshopQueue();
  }, [refreshWorkshopQueue]);

  const openQueuedInvoice = (invoice: Invoice) => {
    persistActiveJob();
    const existing = jobs.find(
      (job) => draftsRef.current[job.id]?.openInvoice?.id === invoice.id,
    );
    if (existing) {
      switchJob(existing.id);
      return;
    }
    if (openInvoice?.id === invoice.id) return;

    const nextNum = jobSeq + 1;
    const id = newReceptionJobId();
    const cart = invoiceToCart(invoice);
    const draft: ReceptionDraft = {
      ...emptyReceptionDraft(),
      custPhone:
        invoice.customer?.phone &&
        !isIntakePlaceholderPhone(invoice.customer.phone)
          ? invoice.customer.phone
          : "",
      custName:
        invoice.customer?.name &&
        !isPlaceholderCustomerName(invoice.customer.name)
          ? invoice.customer.name
          : "",
      matchedCustomer: invoice.customer
        ? ({
            id: invoice.customer.id,
            name: invoice.customer.name,
            phone: invoice.customer.phone,
            cars: [],
            usageCount: 0,
            createdAt: new Date(),
            updatedAt: new Date(),
          } as Customer)
        : null,
      carNumber: invoice.car?.number || "",
      carName: invoice.car?.name || "",
      carModel: invoice.car?.model || "",
      carColor: invoice.car?.color || "",
      matchedCar: invoice.car
        ? ({
            ...invoice.car,
            customerId: invoice.customer?.id || "",
            createdAt: new Date(),
            updatedAt: new Date(),
          } as CarType)
        : null,
      openInvoice: invoice,
      selectedServices: cart.services,
      selectedProducts: cart.products,
      finalPrice: Number(invoice.finalPrice),
      notes: invoice.notes || "",
      assignedEmployeeId:
        invoice.assignedEmployeeId || invoice.assignedEmployee?.id || "",
    };
    setJobSeq(nextNum);
    setJobs((prev) => [...prev, { id, number: nextNum }]);
    draftsRef.current[id] = draft;
    restoreDraft(draft);
    setActiveJobId(id);
  };

  const addService = (service: Service) => {
    if (selectedServices.some((s) => s.serviceId === service.id)) return;
    setSelectedServices((prev) => [
      ...prev,
      {
        serviceId: service.id,
        serviceName: service.name,
        price: Number(service.price),
        minPrice: Number(service.price),
      },
    ]);
  };

  const addProduct = (product: Product) => {
    if (selectedProducts.some((p) => p.productId === product.id)) return;
    const uv = Number(product.unitValue) || 1;
    const prodMin = Number(product.minPrice) || Number(product.salePrice);
    setSelectedProducts((prev) => [
      ...prev,
      {
        productId: product.id,
        productName: product.name,
        productPhoto: product.photos?.[0],
        quantity: uv,
        unitPrice: Number(product.salePrice),
        minPrice: prodMin,
        unit: product.unit,
        unitValue: uv,
        unitAdjustable: product.unitAdjustable || false,
        originalUnitValue: uv,
        originalPrice: Number(product.salePrice),
        originalMinPrice: prodMin,
      },
    ]);
  };

  const buildInvoicePayload = () => ({
    services: selectedServices.map((s) => ({
      serviceId: s.serviceId,
      price: s.price,
    })),
    products: selectedProducts.map((p) => ({
      productId: p.productId,
      quantity: p.quantity,
      unitPrice: p.unitPrice,
    })),
    finalPrice,
    notes: notes.trim() || undefined,
    assignedEmployeeId: assignedEmployeeId || undefined,
  });

  const ensureInvoice = async (): Promise<Invoice | null> => {
    if (selectedServices.length === 0 && selectedProducts.length === 0) {
      toast.error(t.reception.needItems);
      return null;
    }
    if (!assignedEmployeeId) {
      toast.error(t.reception.employeeRequired);
      return null;
    }
    if (!carNumber.trim() && !matchedCar) {
      toast.error(t.reception.plateRequired);
      return null;
    }
    if (finalPrice < minPrice) {
      toast.error(t.invoices.priceBelowMin);
      return null;
    }

    const km = parseMileageInput();
    if (mileage.trim() && km === undefined) {
      toast.error(t.reception.mileageRequired);
      return null;
    }
    if (km === undefined) {
      toast.error(t.reception.mileageRequired);
      return null;
    }

    let customerMatch = matchedCustomer;
    let carMatch = matchedCar;
    if (!customerMatch || !carMatch) {
      try {
        const looked = await runIntakeLookup(
          custPhone.trim(),
          carNumber.trim(),
        );
        if (looked.customer) customerMatch = looked.customer;
        if (looked.matchedCar) carMatch = looked.matchedCar;
      } catch {
        // continue with typed values / placeholders
      }
    }

    const resolved = await resolveCustomerAndCar(
      {
        phone: custPhone,
        name: custName || INTAKE_PLACEHOLDER_NAME,
        matchedCustomer: customerMatch,
      },
      {
        number: carNumber,
        name: carName,
        model: carModel,
        color: carColor,
        matchedCar: carMatch
          ? { ...carMatch, customer: { id: customerMatch?.id ?? "" } }
          : null,
      },
    );
    if (!resolved) return null;

    await saveMileageForCar(resolved.carId);

    const payload = {
      customerId: resolved.customerId,
      carId: resolved.carId,
      ...buildInvoicePayload(),
    };

    if (openInvoice) {
      return apiClient.patch<Invoice>(`/invoices/${openInvoice.id}`, payload);
    }
    const created = await apiClient.post<Invoice>("/invoices", payload);
    setOpenInvoice(created);
    return created;
  };

  const handleRegisterService = async () => {
    setIsSaving(true);
    try {
      const inv = await ensureInvoice();
      if (!inv) return;
      if (inv.status !== "PENDING") {
        await updateInvoiceStatus(inv.id, "PENDING");
      }
      setOpenInvoice({ ...inv, status: "PENDING" });
      toast.success(t.reception.registered);
      await refreshProductivity();
      await refreshWorkshopQueue();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t.messages.error.general,
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendToWarehouse = async () => {
    setIsSaving(true);
    try {
      const inv = await ensureInvoice();
      if (!inv) return;
      const updated = await updateInvoiceStatus(inv.id, "IN_SERVICE");
      setOpenInvoice(updated);
      toast.success(t.reception.sentToWarehouse);
      await refreshProductivity();
      await refreshWorkshopQueue();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t.messages.error.general,
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleComplete = async () => {
    if (
      isPlaceholderCustomerName(custName) ||
      !custPhone.trim() ||
      isIntakePlaceholderPhone(custPhone)
    ) {
      toast.error(t.reception.finishNeedsFullInfo);
      return;
    }
    setIsSaving(true);
    try {
      const inv = await ensureInvoice();
      if (!inv) return;
      if (invoiceNeedsCustomerInfo(inv)) {
        toast.error(t.reception.finishNeedsFullInfo);
        return;
      }
      const km = parseMileageInput();
      await updateInvoiceStatus(inv.id, "COMPLETED", km);
      toast.success(t.reception.completed);
      closeJob(activeJobId);
      await refreshProductivity();
      await refreshWorkshopQueue();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t.messages.error.general,
      );
    } finally {
      setIsSaving(false);
    }
  };

  const statusLabel = (status: InvoiceStatus) =>
    (t.invoices.statuses as Record<string, string>)[status] ?? status;

  const filteredServices = services.filter((s) =>
    catalogSearch
      ? s.name.toLowerCase().includes(catalogSearch.toLowerCase())
      : true,
  );
  const filteredProducts = products.filter((p) =>
    catalogSearch
      ? p.name.toLowerCase().includes(catalogSearch.toLowerCase())
      : true,
  );

  const selectedEmployeeStats = productivity?.employees.find(
    (e) => e.id === assignedEmployeeId,
  );

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="size-5 text-primary" />
            {t.reception.productivityTitle}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!productivity || productivity.employees.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t.reception.productivityEmpty}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-sm">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="py-2 text-start font-medium">
                      {t.reception.employeeLabel}
                    </th>
                    <th className="py-2 text-center font-medium">
                      {t.reception.carsToday}
                    </th>
                    <th className="py-2 text-center font-medium">
                      {t.reception.carsWeek}
                    </th>
                    <th className="py-2 text-center font-medium">
                      {t.reception.carsMonth}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {productivity.employees.map((emp) => (
                    <tr
                      key={emp.id}
                      className={cn(
                        "border-b last:border-0",
                        emp.id === assignedEmployeeId && "bg-primary/5",
                      )}
                    >
                      <td className="py-2 font-medium">{emp.name}</td>
                      <td className="py-2 text-center tabular-nums">
                        {emp.carsToday}
                      </td>
                      <td className="py-2 text-center tabular-nums">
                        {emp.carsWeek}
                      </td>
                      <td className="py-2 text-center tabular-nums">
                        {emp.carsMonth}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

    <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
      {jobs.map((job) => {
        const active = job.id === activeJobId;
        const draft =
          job.id === activeJobId ? captureDraft() : draftsRef.current[job.id];
        const plate = draft?.carNumber?.trim();
        return (
          <div
            key={job.id}
            className={cn(
              "flex shrink-0 items-center gap-0.5 rounded-lg border",
              active
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-background",
            )}
          >
            <button
              type="button"
              onClick={() => switchJob(job.id)}
              className="px-2.5 py-1.5 text-xs font-medium"
            >
              {t.reception.carTab.replace("{n}", String(job.number))}
              {plate ? ` · ${plate}` : ""}
            </button>
            {jobs.length > 1 ? (
              <button
                type="button"
                className={cn(
                  "pe-1.5 opacity-70 hover:opacity-100",
                  active && "text-primary-foreground",
                )}
                onClick={() => closeJob(job.id)}
                aria-label={t.reception.closeCarTab}
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>
        );
      })}
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="h-8 shrink-0 gap-1 px-2"
        onClick={addJob}
      >
        <Plus className="size-3.5" />
        {t.reception.addCarTab}
      </Button>
    </div>

    {workshopQueue.length > 0 ? (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">{t.reception.openCars}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {workshopQueue.map((inv) => (
            <Button
              key={inv.id}
              type="button"
              size="sm"
              variant={openInvoice?.id === inv.id ? "default" : "outline"}
              onClick={() => openQueuedInvoice(inv)}
            >
              <Car className="size-3.5" />
              <span className="ms-1">
                {inv.car?.number || inv.invoiceNumber}
              </span>
              {invoiceNeedsCustomerInfo(inv) ? (
                <Badge variant="secondary" className="ms-1 text-[10px]">
                  {t.reception.missingCustomerBadge}
                </Badge>
              ) : null}
            </Button>
          ))}
        </CardContent>
      </Card>
    ) : null}

    <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
      {/* Intake + history */}
      <div className="space-y-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <User className="size-5 text-primary" />
              {t.reception.intakeTitle}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-muted-foreground">
              {t.reception.optionalCustomerHint}
            </p>
            <div className="space-y-1.5">
              <Label className="flex items-center justify-between gap-2">
                <span>
                  {t.invoices.customerPhone}{" "}
                  <span className="text-muted-foreground">
                    ({t.reception.optional})
                  </span>
                </span>
                {(isSearchingIntake || isLookingUp) && (
                  <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
                )}
              </Label>
              <PhoneInput
                value={custPhone}
                onValueChange={setCustPhone}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleLookup();
                  }
                }}
                placeholder="7803538208"
              />
            </div>
            <div className="space-y-1.5">
              <Label>
                {t.invoices.customerName}{" "}
                <span className="text-muted-foreground">
                  ({t.reception.optional})
                </span>
              </Label>
              <Input
                value={custName}
                onChange={(e) => setCustName(e.target.value)}
              />
            </div>
            {matchedCustomer && (
              <p className="text-xs text-primary">
                {t.reception.knownCustomer}
                {customerCars.length > 0 &&
                  ` · ${t.reception.carsRegistered.replace("{count}", String(customerCars.length))}`}
              </p>
            )}
            {customerCars.length > 1 && (
              <div className="space-y-1.5">
                <Label>{t.reception.selectCar}</Label>
                <div className="flex flex-col gap-1.5">
                  {customerCars.map((car) => (
                    <Button
                      key={car.id}
                      type="button"
                      variant={matchedCar?.id === car.id ? "default" : "outline"}
                      size="sm"
                      className="h-auto justify-start py-2 text-start"
                      onClick={() => handleSelectCar(car)}
                    >
                      <Car className="me-2 size-4 shrink-0" />
                      <span className="flex flex-col items-start gap-0.5">
                        <span className="font-medium">
                          <IraqiPlateText value={car.number} />
                        </span>
                        <span className="text-xs opacity-80">
                          {[car.name, car.model, car.color].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                    </Button>
                  ))}
                </div>
              </div>
            )}
            <Separator />
            <div className="space-y-1.5">
              <Label>{t.invoices.carNumber}</Label>
              <IraqiPlateInput
                value={carNumber}
                enabled={iraqPlates}
                onChange={setCarNumber}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label>{t.invoices.carName}</Label>
                <Input value={carName} onChange={(e) => setCarName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>{t.invoices.carModel}</Label>
                <Input value={carModel} onChange={(e) => setCarModel(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>{t.invoices.carColor}</Label>
              <Input value={carColor} onChange={(e) => setCarColor(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reception-mileage">{t.reception.mileageLabel}</Label>
              <Input
                id="reception-mileage"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                dir="ltr"
                value={mileage}
                onChange={(e) => setMileage(e.target.value)}
                placeholder="85000"
              />
              <p className="text-xs text-muted-foreground">
                {previousMileage != null
                  ? t.reception.mileagePrevious.replace(
                      "{km}",
                      previousMileage.toLocaleString("ar-IQ"),
                    )
                  : t.reception.mileageHint}
              </p>
            </div>
            <Button
              className="w-full"
              onClick={() => void handleLookup()}
              disabled={isLookingUp}
            >
              {isLookingUp ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Search className="size-4" />
              )}
              <span className="ms-2">{t.reception.lookup}</span>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <History className="size-5" />
              {t.reception.history}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <ScrollArea className="h-[220px]">
              {pastInvoices.length === 0 ? (
                <p className="p-4 text-center text-sm text-muted-foreground">
                  {t.reception.noHistory}
                </p>
              ) : (
                <ul className="divide-y">
                  {pastInvoices.map((inv) => (
                    <li key={inv.id} className="px-4 py-3 text-sm">
                      <div className="flex justify-between gap-2">
                        <span className="font-medium" dir="ltr">
                          {inv.invoiceNumber}
                        </span>
                        <Badge variant="outline" className="text-xs">
                          {statusLabel(inv.status)}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {new Date(inv.createdAt).toLocaleDateString("ar-SA")} ·{" "}
                        {Number(inv.finalPrice)} {t.currency.symbol}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </ScrollArea>
          </CardContent>
        </Card>

        {openInvoice && (
          <Card className="border-primary/40 bg-primary/5">
            <CardContent className="pt-4 text-sm">
              <p className="font-medium">{t.reception.currentJob}</p>
              <p className="text-muted-foreground" dir="ltr">
                {openInvoice.invoiceNumber} — {statusLabel(openInvoice.status)}
              </p>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Catalog + actions */}
      <Card className="flex min-h-[520px] flex-col overflow-hidden">
        <CardHeader className="shrink-0 space-y-3 border-b pb-4">
          <CardTitle className="text-base">{t.reception.addItemsTitle}</CardTitle>
          <div className="relative">
            <Search className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={catalogSearch}
              onChange={(e) => setCatalogSearch(e.target.value)}
              placeholder={t.pos.searchPlaceholder}
              className="ps-9"
              disabled={!canWork}
            />
          </div>
          <Tabs
            value={catalogTab}
            onValueChange={(v) => setCatalogTab(v as "services" | "products")}
          >
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="services" disabled={!canWork}>
                <Wrench className="size-4" />
                <span className="ms-1">{t.invoices.services}</span>
              </TabsTrigger>
              <TabsTrigger value="products" disabled={!canWork}>
                <Package className="size-4" />
                <span className="ms-1">{t.invoices.products}</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </CardHeader>

        <CardContent className="flex min-h-0 flex-1 flex-col gap-3 p-4">
          {!canWork ? (
            <p className="flex flex-1 items-center justify-center text-center text-sm text-muted-foreground">
              {t.reception.startWithLookup}
            </p>
          ) : isLoadingCatalog ? (
            <div className="flex flex-1 items-center justify-center">
              <Loader2 className="size-8 animate-spin text-primary" />
            </div>
          ) : (
            <ScrollArea className="flex-1">
              <div className="grid gap-2 sm:grid-cols-2">
                {catalogTab === "services"
                  ? filteredServices.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => addService(s)}
                        className="rounded-lg border p-3 text-start hover:border-primary"
                      >
                        <span className="text-sm font-medium">{s.name}</span>
                        <p className="text-primary font-bold">
                          {Number(s.price)} {t.currency.symbol}
                        </p>
                      </button>
                    ))
                  : filteredProducts.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => addProduct(p)}
                        className="rounded-lg border p-3 text-start hover:border-primary"
                      >
                        <span className="text-sm font-medium">{p.name}</span>
                        <p className="text-primary font-bold">
                          {Number(p.salePrice)} {t.currency.symbol}
                        </p>
                      </button>
                    ))}
              </div>
            </ScrollArea>
          )}

          <Separator />

          <div className="space-y-2 text-sm">
            {selectedServices.map((s) => (
              <div key={s.serviceId} className="flex justify-between">
                <span>{s.serviceName}</span>
                <span>
                  {s.price} {t.currency.symbol}
                </span>
              </div>
            ))}
            {selectedProducts.map((p) => (
              <div key={p.productId} className="flex justify-between">
                <span>{p.productName}</span>
                <span>
                  {p.unitPrice} {t.currency.symbol}
                </span>
              </div>
            ))}
            <div className="flex justify-between border-t pt-2 font-bold">
              <span>{t.invoices.finalPrice}</span>
              <span>
                {finalPrice} {t.currency.symbol}
              </span>
            </div>
          </div>

          <div className="space-y-2 rounded-lg border p-3">
            <Label>{t.reception.employeeLabel}</Label>
            <Select
              value={assignedEmployeeId || "none"}
              onValueChange={(v) =>
                setAssignedEmployeeId(v === "none" ? "" : v)
              }
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder={t.reception.employeeLabel} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">—</SelectItem>
                {employees.map((emp) => (
                  <SelectItem key={emp.id} value={emp.id}>
                    {emp.name}
                    {emp.position ? ` · ${emp.position}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {t.reception.employeeHint}
            </p>
            {employees.length === 0 ? (
              <p className="text-xs text-amber-600">{t.reception.employeeNone}</p>
            ) : null}
            {selectedEmployeeStats ? (
              <div className="grid grid-cols-3 gap-2 pt-1 text-center text-xs">
                <div className="rounded-md bg-muted/50 p-2">
                  <p className="text-muted-foreground">{t.reception.carsToday}</p>
                  <p className="text-lg font-bold tabular-nums">
                    {selectedEmployeeStats.carsToday}
                  </p>
                </div>
                <div className="rounded-md bg-muted/50 p-2">
                  <p className="text-muted-foreground">{t.reception.carsWeek}</p>
                  <p className="text-lg font-bold tabular-nums">
                    {selectedEmployeeStats.carsWeek}
                  </p>
                </div>
                <div className="rounded-md bg-muted/50 p-2">
                  <p className="text-muted-foreground">{t.reception.carsMonth}</p>
                  <p className="text-lg font-bold tabular-nums">
                    {selectedEmployeeStats.carsMonth}
                  </p>
                </div>
              </div>
            ) : null}
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            <Button
              variant="outline"
              disabled={!canWork || isSaving}
              onClick={() => void handleRegisterService()}
            >
              <ClipboardList className="size-4" />
              <span className="ms-1">{t.reception.register}</span>
            </Button>
            <Button
              disabled={!canWork || isSaving}
              onClick={() => void handleSendToWarehouse()}
            >
              <Warehouse className="size-4" />
              <span className="ms-1">{t.reception.toWarehouse}</span>
            </Button>
            <Button
              variant="secondary"
              disabled={!canWork || isSaving}
              onClick={() => void handleComplete()}
            >
              <CheckCircle className="size-4" />
              <span className="ms-1">{t.reception.finish}</span>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
    </div>
  );
}
