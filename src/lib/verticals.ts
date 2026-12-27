import type { MessageTemplate, Service, Workspace, WorkspaceLabels } from "./types";

export interface VerticalPreset {
  id: Workspace["businessType"];
  label: string;
  tagline: string;
  defaultHours: string;
  sampleName: string;
  labels: WorkspaceLabels;
  services: Omit<Service, "id" | "workspaceId">[];
  templates: Pick<MessageTemplate, "trigger" | "body">[];
}

export const DEFAULT_LABELS: WorkspaceLabels = {
  customerSingular: "Customer",
  customerPlural: "Customers",
  bookingSingular: "Booking",
  bookingPlural: "Bookings",
  staffSingular: "Staff",
};

export const VERTICAL_PRESETS: VerticalPreset[] = [
  {
    id: "other",
    label: "General / Custom Business",
    tagline: "Flexible setup for retail, agencies, freelancers, consultants & any sector",
    defaultHours: "09:00 - 19:00",
    sampleName: "My Business",
    labels: {
      customerSingular: "Client",
      customerPlural: "Clients",
      bookingSingular: "Booking",
      bookingPlural: "Bookings",
      staffSingular: "Team Member",
    },
    services: [
      { name: "Consultation", durationMin: 30, priceCents: 50000, active: true },
      { name: "Standard Service", durationMin: 60, priceCents: 150000, active: true },
      { name: "Follow-up Session", durationMin: 30, priceCents: 40000, active: true },
    ],
    templates: [
      {
        trigger: "booking_confirmation",
        body: "Hi {name}! Your {service} with {business} is confirmed for {date} at {time}. Manage or reschedule: {manageLink}",
      },
      {
        trigger: "reminder_24h",
        body: "Reminder: Hi {name}, looking forward to your {service} with {business} on {date} at {time}. Need to reschedule? {manageLink}",
      },
      {
        trigger: "post_visit_review",
        body: "Thank you for choosing {business}, {name}! A quick review means a lot to us: {link}",
      },
      {
        trigger: "win_back_30d",
        body: "Hi {name}, we'd love to work with you again at {business}. Book your next slot in 10 seconds: {link}",
      },
    ],
  },
  {
    id: "salon",
    label: "Salon & Spa",
    tagline: "High repeat visits, no-show prevention & rebook nudges",
    defaultHours: "09:30 - 20:30",
    sampleName: "Glow Studio Salon",
    labels: {
      customerSingular: "Client",
      customerPlural: "Clients",
      bookingSingular: "Appointment",
      bookingPlural: "Appointments",
      staffSingular: "Stylist",
    },
    services: [
      { name: "Haircut & Styling", durationMin: 45, priceCents: 60000, active: true },
      { name: "Hydra Glow Facial", durationMin: 60, priceCents: 180000, active: true },
      { name: "Root Touch-up & Spa", durationMin: 90, priceCents: 240000, active: true },
      { name: "Gel Manicure", durationMin: 45, priceCents: 95000, active: true },
    ],
    templates: [
      {
        trigger: "booking_confirmation",
        body: "Hi {name}! Your {service} at {business} is confirmed for {date} at {time}. Reschedule anytime: {manageLink}",
      },
      {
        trigger: "reminder_24h",
        body: "Reminder: Hi {name}, we can't wait to see you at {business} for {service} on {date} at {time}!",
      },
      {
        trigger: "post_visit_review",
        body: "Thank you for visiting {business}, {name}! Loved your {service}? Leave us a quick review: {link}",
      },
      {
        trigger: "win_back_30d",
        body: "Hi {name}, time for a refresh! It's been 30 days since your last visit to {business}. Book your next slot: {link}",
      },
    ],
  },
  {
    id: "clinic",
    label: "Clinic & Dental",
    tagline: "Appointment confirmations, care check-ins & missed-slot protection",
    defaultHours: "09:00 - 19:00",
    sampleName: "CarePlus Dental Clinic",
    labels: {
      customerSingular: "Patient",
      customerPlural: "Patients",
      bookingSingular: "Appointment",
      bookingPlural: "Appointments",
      staffSingular: "Doctor",
    },
    services: [
      { name: "General Consultation", durationMin: 30, priceCents: 50000, active: true },
      { name: "Dental Cleaning & Scaling", durationMin: 45, priceCents: 150000, active: true },
      { name: "Follow-up Checkup", durationMin: 20, priceCents: 30000, active: true },
      { name: "Teeth Whitening", durationMin: 60, priceCents: 450000, active: true },
    ],
    templates: [
      {
        trigger: "booking_confirmation",
        body: "Hello {name}, your {service} appointment at {business} is confirmed for {date} at {time}. Please arrive 10 mins early. Manage: {manageLink}",
      },
      {
        trigger: "reminder_24h",
        body: "Appointment reminder from {business}: {name}, your {service} is scheduled for {date} at {time}. Reschedule: {manageLink}",
      },
      {
        trigger: "post_visit_review",
        body: "Hi {name}, hope you're recovering well after your {service} at {business}. Please share your feedback: {link}",
      },
      {
        trigger: "win_back_30d",
        body: "Hi {name}, a friendly reminder from {business} to schedule your routine checkup. Book online: {link}",
      },
    ],
  },
  {
    id: "home_services",
    label: "Home Services",
    tagline: "AC, plumbing & electrical jobs with quick quote-to-invoice reminders",
    defaultHours: "08:00 - 20:00",
    sampleName: "SwiftFix Home Services",
    labels: {
      customerSingular: "Customer",
      customerPlural: "Customers",
      bookingSingular: "Job",
      bookingPlural: "Jobs",
      staffSingular: "Technician",
    },
    services: [
      { name: "AC Service & Jet Wash", durationMin: 60, priceCents: 79900, active: true },
      { name: "Inspection & Diagnosis", durationMin: 45, priceCents: 35000, active: true },
      { name: "Plumbing Repair", durationMin: 60, priceCents: 60000, active: true },
      { name: "Electrical Fitting", durationMin: 60, priceCents: 55000, active: true },
    ],
    templates: [
      {
        trigger: "booking_confirmation",
        body: "Hi {name}! Your {service} visit from {business} is scheduled for {date} at {time}. Manage or reschedule: {manageLink}",
      },
      {
        trigger: "reminder_24h",
        body: "Reminder from {business}: {name}, our technician is booked for {service} on {date} at {time}.",
      },
      {
        trigger: "post_visit_review",
        body: "Thanks for choosing {business}, {name}! Happy with your {service}? Rate us in 10 seconds: {link}",
      },
      {
        trigger: "win_back_30d",
        body: "Hi {name}, ready for a seasonal service check? Book {business} in 10 seconds: {link}",
      },
    ],
  },
  {
    id: "tutor",
    label: "Tutor & Coach",
    tagline: "Session schedules, monthly fee nudges & student progress check-ins",
    defaultHours: "10:00 - 20:00",
    sampleName: "Apex Academy Coaching",
    labels: {
      customerSingular: "Student",
      customerPlural: "Students",
      bookingSingular: "Class",
      bookingPlural: "Classes",
      staffSingular: "Trainer",
    },
    services: [
      { name: "1-on-1 Session", durationMin: 60, priceCents: 80000, active: true },
      { name: "Trial / Assessment Class", durationMin: 45, priceCents: 30000, active: true },
      { name: "Monthly Batch Fee", durationMin: 60, priceCents: 350000, active: true },
      { name: "Exam Prep Workshop", durationMin: 90, priceCents: 120000, active: true },
    ],
    templates: [
      {
        trigger: "booking_confirmation",
        body: "Hi {name}! Your {service} with {business} is confirmed for {date} at {time}. Reschedule: {manageLink}",
      },
      {
        trigger: "reminder_24h",
        body: "Class reminder: Hi {name}, your {service} with {business} is on {date} at {time}.",
      },
      {
        trigger: "post_visit_review",
        body: "Great session today, {name}! Parents/students can leave a quick review for {business} here: {link}",
      },
      {
        trigger: "win_back_30d",
        body: "Hi {name}, ready to restart your sessions with {business}? Pick a convenient slot here: {link}",
      },
    ],
  },
];
