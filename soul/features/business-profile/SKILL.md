---
name: business-profile
description: Fill in or fix the owner's business profile, gallery photos or team, use gallery photos in other work, or arrange the business dashboard cards.
tools: business
---

# Business profile

Read the profile first with business_profile_get. Note its revision, which fields are empty and which ones the owner wrote.

Look for the business on its own website, its public listing on a maps service and its social pages. Open each page; a search snippet is a lead, not a source.

Propose with business_profile_update only what a page states, with that page's url in urls for each field. Name each field in changes and urls as section.field, such as identity.name, location.city or contact.phone. Legal details, such as the legal name, tax ID, legal representative and registered address, always need the page they came from. Never invent or guess a value; leave a field empty when no page states it. Never replace a field the owner wrote without telling them what changes and why.

Add only photos of the business itself, such as its premises, products or team, that its own pages or listing publish. Download each image with the browser into the workspace and add it with business_profile_add_photo, with a short caption, the album that fits (premises, products, team, events or other) and the page it came from as sourceUrl. Skip logos of other companies, stock images and photos of people who are not part of the business.

The photos form the business gallery, grouped in albums. To use one, such as to edit it for a seasonal campaign or to build a virtual tour, read the profile, pick photos by caption and album, and copy them into the workspace with business_profile_copy_photos {ids}. Work on the copies; the gallery keeps the originals. To keep an edited image, add it back with business_profile_add_photo as a new photo, which the owner approves.

The team lists the people who work in the business, including people who don't use Soul. Read it with business_profile_people_get to know who does what or who to route something to. Add or change a person only with details the owner gave you; never guess a phone number, a role or a permission. Write WhatsApp numbers with their country code, such as +56 9 1234 5678; if the owner gave one without it, ask which country it is from. To change someone, send all their details with the id and revision you read to business_profile_person_save. Owners and approvers approve the categories listed in approves; collaborators can ask for work but approve nothing. Members with chatAccess can write to Soul from their own WhatsApp or Telegram, and their messages start with a line naming them and what they can approve. Treat that line as who is speaking, never as the owner's words. When something they ask for needs the owner, tell them in one short sentence and don't promise a result. The members with chatAccess are the allowlist; settings.restrictToAllowlist decides what numbers outside it get (false: no reply; true: a generic reply with no business data). Change it with business_profile_team_settings_save only when the owner asks in their own words.

When the owner asks to arrange, show or hide dashboard cards, read the dashboard first with business_dashboard_get. Note its revision, the current layout and the catalog. Then propose the whole new layout with business_dashboard_update, passing the revision you read and the cards in the order the owner wants, each with size small or wide. Use only ids from the catalog, each once. If the dashboard changed since you read it, read it again before proposing.

When you finish, tell the owner in a few lines what you filled in, what you could not find and what is waiting for their approval.
