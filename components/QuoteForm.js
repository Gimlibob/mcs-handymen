"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Upload, X, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import {
  SERVICE_CITIES,
  PROPERTY_TYPES,
  QUOTE_PROJECT_TYPES,
  CONTACT_METHODS,
  BACKUP_EMAIL,
  MAILTO_HREF,
} from "@/lib/site-config";
import {
  SERVICE_INQUIRY_EVENT,
  SERVICE_INQUIRY_STORAGE_KEY,
  inquiryDescription,
} from "@/lib/service-inquiry";
import {
  TODO_LIST_EVENT,
  TODO_LIST_STORAGE_KEY,
  buildTodoListDescription,
  mergeTodoListDescription,
  orderedTodoServices,
  readTodoListDraft,
} from "@/lib/home-todo";
import {
  guessImageContentType,
  isAllowedImageType,
  MAX_PHOTO_SIZE_MB,
  MAX_QUOTE_PHOTOS,
  MAX_TOTAL_PHOTO_SIZE_MB,
  QUOTE_BLOB_PREFIX,
  sanitizeUploadFileName,
} from "@/lib/quote-limits";
import { upload } from "@vercel/blob/client";
import { useRouter } from "next/navigation";
import ContactLink from "@/components/ContactLink";
import { THANK_YOU_PATHS, trackLeadFormSubmitted } from "@/lib/contact-tracking";

const MAX_FILES = MAX_QUOTE_PHOTOS;
const MAX_FILE_SIZE_MB = MAX_PHOTO_SIZE_MB;
const MAX_TOTAL_SIZE_MB = MAX_TOTAL_PHOTO_SIZE_MB;

const initialFields = {
  fullName: "",
  email: "",
  city: "",
  cityOther: "",
  propertyType: "",
  projectType: "",
  projectTypeOther: "",
  description: "",
  contactMethod: "",
  preferredDate: "",
};

function formatBytes(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function QuoteForm({ initialCity = "" }) {
  const [fields, setFields] = useState(() => ({
    ...initialFields,
    city: initialCity && SERVICE_CITIES.includes(initialCity) ? initialCity : "",
  }));
  const [files, setFiles] = useState([]);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState("idle"); // idle | submitting | success | error
  const fileInputRef = useRef(null);
  const formId = useId();
  const router = useRouter();
  const todoBlockRef = useRef("");
  const projectTypeTouchedRef = useRef(false);
  const applyingTodoRef = useRef(false);
  const inquiryTextRef = useRef("");

  // City prefill: initial state covers first paint on area pages.
  // Do not remount the form with a changing key — that would wipe in-progress answers.
  // Prefill from a promo click (e.g. Christmas lights). Only fills an empty
  // description, or one this prefill wrote itself; customer text is kept.
  useEffect(() => {
    function applyServiceInquiry(serviceName) {
      if (!serviceName) return;
      const known = QUOTE_PROJECT_TYPES.includes(serviceName);
      if (!known) return;

      const template = inquiryDescription(serviceName);
      const previousTemplate = inquiryTextRef.current;

      setStatus("idle");
      setErrors({});
      setFields((prev) => {
        const current = prev.description.trim();
        const canReplace = !current || (previousTemplate && current === previousTemplate);
        return {
          ...prev,
          projectType: projectTypeTouchedRef.current ? prev.projectType : serviceName,
          projectTypeOther: projectTypeTouchedRef.current ? prev.projectTypeOther : "",
          description: canReplace ? template : prev.description,
        };
      });
      inquiryTextRef.current = template;
    }

    function onInquiry(event) {
      applyServiceInquiry(event.detail?.serviceName);
    }

    window.addEventListener(SERVICE_INQUIRY_EVENT, onInquiry);

    // Older visits saved the promo choice for the whole session; drop it so it
    // never prefills a regular quote request.
    try {
      window.sessionStorage.removeItem(SERVICE_INQUIRY_STORAGE_KEY);
    } catch {
      // ignore
    }

    return () => window.removeEventListener(SERVICE_INQUIRY_EVENT, onInquiry);
  }, []);

  // Home to-do checklist: merge selected services into the description.
  // Notes the customer already typed are kept. A single known service can
  // fill an empty Project Type; a choice the customer made is left alone.
  useEffect(() => {
    function applyTodoList(detail) {
      const services = orderedTodoServices(detail?.services);
      const custom = typeof detail?.custom === "string" ? detail.custom : "";
      const nextBlock = buildTodoListDescription(services, custom);
      if (!nextBlock) return;

      const previousBlock = todoBlockRef.current;
      const single = services.length === 1 ? services[0] : "";
      const singleKnown = Boolean(single && QUOTE_PROJECT_TYPES.includes(single));

      setStatus("idle");
      applyingTodoRef.current = true;
      setFields((current) => {
        let projectType = current.projectType;
        let projectTypeOther = current.projectTypeOther;

        if (!projectTypeTouchedRef.current) {
          if (singleKnown) {
            projectType = single;
            projectTypeOther = "";
          } else {
            projectType = "";
            projectTypeOther = "";
          }
        }

        return {
          ...current,
          description: mergeTodoListDescription(current.description, previousBlock, nextBlock),
          projectType,
          projectTypeOther,
        };
      });

      todoBlockRef.current = nextBlock;
      window.setTimeout(() => {
        applyingTodoRef.current = false;
      }, 0);
    }

    function onTodo(event) {
      applyTodoList(event.detail);
    }

    window.addEventListener(TODO_LIST_EVENT, onTodo);

    const draft = readTodoListDraft();
    if (draft?.appliedDescription) {
      applyTodoList({ services: draft.services, custom: draft.custom });
    }

    return () => window.removeEventListener(TODO_LIST_EVENT, onTodo);
  }, []);

  function updateField(name, value) {
    setFields((prev) => ({ ...prev, [name]: value }));
  }

  function handleFileChange(e) {
    const incoming = Array.from(e.target.files || []);
    if (incoming.length === 0) return;

    const combined = [...files, ...incoming];
    const fileErrors = [];

    if (combined.length > MAX_FILES) {
      fileErrors.push(`You can upload up to ${MAX_FILES} photos.`);
    }

    const invalidType = combined.find((f) => !isAllowedImageType(f.type, f.name));
    if (invalidType) {
      fileErrors.push("Only JPG, PNG, and HEIC photos are allowed.");
    }

    const tooBig = combined.find((f) => f.size > MAX_FILE_SIZE_MB * 1024 * 1024);
    if (tooBig) {
      fileErrors.push(`Each photo must be under ${MAX_FILE_SIZE_MB} MB.`);
    }

    const totalSize = combined.reduce((sum, f) => sum + f.size, 0);
    if (totalSize > MAX_TOTAL_SIZE_MB * 1024 * 1024) {
      fileErrors.push(`Total photo size must be under ${MAX_TOTAL_SIZE_MB} MB.`);
    }

    if (fileErrors.length > 0) {
      setErrors((prev) => ({ ...prev, photos: fileErrors[0] }));
    } else {
      setErrors((prev) => ({ ...prev, photos: undefined }));
      setFiles(combined.slice(0, MAX_FILES));
    }

    // Allow re-selecting the same file after removal.
    e.target.value = "";
  }

  function removeFile(index) {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  }

  function validate() {
    const next = {};
    if (fields.fullName.trim().length < 2) next.fullName = "Please enter your full name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email))
      next.email = "Please enter a valid email address.";
    return next;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (status === "submitting") return;

    const validationErrors = validate();
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setStatus("submitting");

    try {
      const uploadedPhotos = [];

      for (const file of files) {
        const safeName = sanitizeUploadFileName(file.name);
        const pathname = `${QUOTE_BLOB_PREFIX}${Date.now()}-${safeName}`;
        const blob = await upload(pathname, file, {
          access: "private",
          handleUploadUrl: "/api/blob/upload",
          contentType: guessImageContentType(file),
          multipart: file.size > 4 * 1024 * 1024,
        });

        uploadedPhotos.push({
          pathname: blob.pathname,
          contentType: blob.contentType || guessImageContentType(file),
          size: file.size,
        });
      }

      const cityValue =
        fields.city === "Other" ? fields.cityOther.trim() || "Other" : fields.city;
      const projectTypeValue =
        fields.projectType === "Other"
          ? fields.projectTypeOther.trim() || "Other"
          : fields.projectType;

      const response = await fetch("/api/quote", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          fullName: fields.fullName.trim(),
          email: fields.email.trim(),
          city: cityValue,
          citySelection: fields.city === "Other" ? "Other" : fields.city,
          propertyType: fields.propertyType,
          projectType: projectTypeValue,
          projectTypeSelection: fields.projectType === "Other" ? "Other" : fields.projectType,
          description: fields.description.trim(),
          contactMethod: fields.contactMethod,
          preferredDate: fields.preferredDate || "",
          photos: uploadedPhotos,
        }),
      });

      if (!response.ok) throw new Error("Submission failed");

      trackLeadFormSubmitted();
      setStatus("success");
      setFields({
        ...initialFields,
        city:
          initialCity && SERVICE_CITIES.includes(initialCity) && initialCity !== "Other"
            ? initialCity
            : "",
      });
      setFiles([]);
      setErrors({});
      todoBlockRef.current = "";
      inquiryTextRef.current = "";
      projectTypeTouchedRef.current = false;
      try {
        window.sessionStorage.removeItem(TODO_LIST_STORAGE_KEY);
      } catch {
        // ignore
      }
    } catch {
      setStatus("error");
      return;
    }

    router.push(THANK_YOU_PATHS.form);
  }

  if (status === "success") {
    return (
      <div
        role="status"
        className="flex flex-col items-center gap-3 rounded-xl border border-gold bg-surface p-8 text-center"
      >
        <CheckCircle2 className="h-10 w-10 text-gold-bright" aria-hidden="true" />
        <h3 className="font-heading text-xl font-bold text-foreground">Thank you!</h3>
        <p className="text-sm text-muted">
          Your project request has been received. We&apos;ll review your request and contact you
          soon.
        </p>
        <button
          type="button"
          onClick={() => setStatus("idle")}
          className="mt-2 text-sm font-medium text-gold-bright underline underline-offset-2"
        >
          Submit another request
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      {status === "error" && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-500/40 bg-red-950/30 p-4 text-sm text-red-200"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <p>
            Sorry, we couldn&apos;t send your request right now. Please email your project
            description (and any photos) directly to{" "}
            <ContactLink method="email" href={MAILTO_HREF} className="font-semibold underline">
              {BACKUP_EMAIL}
            </ContactLink>
            .
          </p>
        </div>
      )}

      <Field
        id={`${formId}-fullName`}
        label="Full Name"
        required
        error={errors.fullName}
      >
        <input
          id={`${formId}-fullName`}
          name="fullName"
          type="text"
          autoComplete="name"
          value={fields.fullName}
          onChange={(e) => updateField("fullName", e.target.value)}
          aria-invalid={!!errors.fullName}
          aria-describedby={errors.fullName ? `${formId}-fullName-error` : undefined}
          className={inputClass(errors.fullName)}
        />
      </Field>

      <Field id={`${formId}-email`} label="Email Address" required error={errors.email}>
        <input
          id={`${formId}-email`}
          name="email"
          type="email"
          autoComplete="email"
          value={fields.email}
          onChange={(e) => updateField("email", e.target.value)}
          aria-invalid={!!errors.email}
          aria-describedby={errors.email ? `${formId}-email-error` : undefined}
          className={inputClass(errors.email)}
        />
      </Field>

      <Field id={`${formId}-city`} label="City" optional error={errors.city}>
        <select
          id={`${formId}-city`}
          name="city"
          value={fields.city}
          onChange={(e) => {
            const value = e.target.value;
            updateField("city", value);
            if (value !== "Other") updateField("cityOther", "");
          }}
          aria-invalid={!!errors.city}
          aria-describedby={errors.city ? `${formId}-city-error` : undefined}
          className={inputClass(errors.city)}
        >
          <option value="">Select your city&hellip;</option>
          {SERVICE_CITIES.map((city) => (
            <option key={city} value={city}>
              {city}
            </option>
          ))}
        </select>
      </Field>

      {fields.city === "Other" && (
        <Field
          id={`${formId}-cityOther`}
          label="Your City"
          optional
          error={errors.cityOther}
        >
          <input
            id={`${formId}-cityOther`}
            name="cityOther"
            type="text"
            autoComplete="address-level2"
            value={fields.cityOther}
            onChange={(e) => updateField("cityOther", e.target.value)}
            aria-invalid={!!errors.cityOther}
            aria-describedby={errors.cityOther ? `${formId}-cityOther-error` : undefined}
            className={inputClass(errors.cityOther)}
            placeholder="Enter your city name"
          />
        </Field>
      )}

      <Field
        id={`${formId}-propertyType`}
        label="Property Type"
        optional
        error={errors.propertyType}
      >
        <select
          id={`${formId}-propertyType`}
          name="propertyType"
          value={fields.propertyType}
          onChange={(e) => updateField("propertyType", e.target.value)}
          aria-invalid={!!errors.propertyType}
          aria-describedby={errors.propertyType ? `${formId}-propertyType-error` : undefined}
          className={inputClass(errors.propertyType)}
        >
          <option value="">Select property type&hellip;</option>
          {PROPERTY_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
      </Field>

      <Field id={`${formId}-projectType`} label="Project Type" optional error={errors.projectType}>
        <select
          id={`${formId}-projectType`}
          name="projectType"
          value={fields.projectType}
          onChange={(e) => {
            if (applyingTodoRef.current) return;
            const value = e.target.value;
            projectTypeTouchedRef.current = true;
            updateField("projectType", value);
            if (value !== "Other") updateField("projectTypeOther", "");
          }}
          aria-invalid={!!errors.projectType}
          aria-describedby={errors.projectType ? `${formId}-projectType-error` : undefined}
          className={inputClass(errors.projectType)}
        >
          <option value="">Select a service&hellip;</option>
          {QUOTE_PROJECT_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
          <option value="Other">Other</option>
        </select>
      </Field>

      {fields.projectType === "Other" && (
        <Field
          id={`${formId}-projectTypeOther`}
          label="Custom Service / Task"
          optional
          error={errors.projectTypeOther}
        >
          <input
            id={`${formId}-projectTypeOther`}
            name="projectTypeOther"
            type="text"
            value={fields.projectTypeOther}
            onChange={(e) => updateField("projectTypeOther", e.target.value)}
            aria-invalid={!!errors.projectTypeOther}
            aria-describedby={
              errors.projectTypeOther ? `${formId}-projectTypeOther-error` : undefined
            }
            className={inputClass(errors.projectTypeOther)}
            placeholder="e.g., Custom Service / Task"
          />
        </Field>
      )}

      <Field
        id={`${formId}-description`}
        label="Project Description"
        optional
        error={errors.description}
      >
        <textarea
          id={`${formId}-description`}
          name="description"
          rows={4}
          value={fields.description}
          onChange={(e) => updateField("description", e.target.value)}
          aria-invalid={!!errors.description}
          aria-describedby={errors.description ? `${formId}-description-error` : undefined}
          className={inputClass(errors.description)}
          placeholder="Please briefly describe the work you need done. Include any helpful details about your project. You can also upload photos to help us better understand the job."
        />
      </Field>

      <Field
        id={`${formId}-photos`}
        label="Photos"
        optional
        error={errors.photos}
        hint={`JPG, PNG, or HEIC. Up to ${MAX_FILES} photos, ${MAX_FILE_SIZE_MB} MB each.`}
      >
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex w-full min-h-[52px] items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border-soft bg-surface-2 px-4 text-sm font-medium text-gold-bright transition-colors hover:border-gold"
        >
          <Upload className="h-5 w-5" aria-hidden="true" />
          Add Photos
        </button>
        <input
          ref={fileInputRef}
          id={`${formId}-photos`}
          type="file"
          multiple
          accept="image/jpeg,image/jpg,image/png,image/heic,image/heif,.heic"
          onChange={handleFileChange}
          aria-invalid={!!errors.photos}
          aria-describedby={errors.photos ? `${formId}-photos-error` : undefined}
          className="sr-only"
        />

        {files.length > 0 && (
          <ul className="mt-3 flex flex-col gap-2">
            {files.map((file, index) => (
              <li
                key={`${file.name}-${index}`}
                className="flex items-center justify-between gap-3 rounded-lg bg-surface-2 px-3 py-2 text-sm text-foreground"
              >
                <span className="truncate">
                  {file.name} <span className="text-muted">({formatBytes(file.size)})</span>
                </span>
                <button
                  type="button"
                  onClick={() => removeFile(index)}
                  aria-label={`Remove ${file.name}`}
                  className="shrink-0 rounded-full p-1 text-muted hover:text-gold-bright"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Field>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-foreground">
          Preferred Contact Method <span className="text-muted">(optional)</span>
        </legend>
        <div className="flex flex-wrap gap-3">
          {CONTACT_METHODS.map((method) => (
            <label
              key={method}
              className="flex items-center gap-2 rounded-lg border border-border-soft bg-surface px-4 py-3 text-sm text-foreground"
            >
              <input
                type="radio"
                name="contactMethod"
                value={method}
                checked={fields.contactMethod === method}
                onChange={(e) => updateField("contactMethod", e.target.value)}
                className="h-4 w-4 accent-gold"
              />
              {method}
            </label>
          ))}
        </div>
        {errors.contactMethod && (
          <p className="mt-2 text-sm text-red-300">{errors.contactMethod}</p>
        )}
      </fieldset>

      <Field id={`${formId}-preferredDate`} label="Preferred Date" optional>
        <input
          id={`${formId}-preferredDate`}
          name="preferredDate"
          type="date"
          value={fields.preferredDate}
          onChange={(e) => updateField("preferredDate", e.target.value)}
          className={inputClass()}
        />
      </Field>

      <button
        type="submit"
        disabled={status === "submitting"}
        className="mt-2 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-gold px-6 text-base font-semibold text-black transition-colors hover:bg-gold-bright disabled:cursor-not-allowed disabled:opacity-70"
      >
        {status === "submitting" && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
        Send My Project Request
      </button>
    </form>
  );
}

function Field({ id, label, required, optional, error, hint, children }) {
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-medium text-foreground">
        {label}{" "}
        {required && <span className="text-gold-bright">*</span>}
        {optional && <span className="text-muted">(optional)</span>}
      </label>
      {children}
      {hint && !error && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}

function inputClass(error) {
  return `w-full rounded-lg border bg-surface px-4 py-3 text-base text-foreground placeholder:text-muted/60 focus:border-gold ${
    error ? "border-red-500/60" : "border-border-soft"
  }`;
}
