import React, { useState } from "react";
import { Search, Users, Package, Phone, MapPin, Pencil, ArrowUpRight, Archive, RotateCcw, Eye, Plus, Layers } from "lucide-react";
import { Photo, customerPhoto, productPhoto } from "./Images";
import { Button, Select, Status, money } from "./shared";

function SearchBox({ value, change, placeholder }) {
  return <label className="catalog-search"><span className="sr-only">{placeholder}</span><Search size={18} aria-hidden="true"/><input type="search" value={value} onChange={e => change(e.target.value)} placeholder={placeholder}/></label>;
}
function Empty({ icon: Icon, title, text }) {
  return <div className="catalog-empty"><Icon size={34} aria-hidden="true"/><h3>{title}</h3><p>{text}</p></div>;
}
const includes = (value, query) => String(value ?? "").toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
export function CustomerDirectory({ customers, onProfile, onEdit, busy }) {
  const [query, setQuery] = useState(""), [status, setStatus] = useState("all"), [sort, setSort] = useState("name");
  const rows = customers.filter(c => [c.full_name,c.contact_number,c.address,c.username].some(v => includes(v, query)) && (status === "all" || (status === "overdue" ? Number(c.overdue_count)>0 : (c.account_status || "no login") === status))).sort((a,b) => sort === "balance" ? Number(b.balance_cents)-Number(a.balance_cents) : String(a.full_name).localeCompare(String(b.full_name)));
  return <>
    <div className="directory-summary"><div><Users size={19}/><span>Total customers</span><strong>{customers.length}</strong></div><div><Layers size={19}/><span>With active debts</span><strong>{customers.filter(c=>Number(c.active_count)>0).length}</strong></div><div><span>Total outstanding</span><strong>{money(customers.reduce((sum,c)=>sum+Number(c.balance_cents||0),0))}</strong></div></div>
    <div className="catalog-toolbar"><SearchBox value={query} change={setQuery} placeholder="Search customers"/><Select label="Account / debt status" value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All customers</option><option value="active">Active account</option><option value="pending">Pending account</option><option value="inactive">Inactive account</option><option value="no login">No login</option><option value="overdue">Overdue debts</option></Select><Select label="Sort by" value={sort} onChange={e=>setSort(e.target.value)}><option value="name">Name A–Z</option><option value="balance">Highest balance</option></Select></div>
    <p className="result-count" role="status">{rows.length} of {customers.length} customers</p>
    <div className="customer-grid">{rows.map(c=><article className="customer-card" key={c.id}>
      <div className="customer-card-head"><Photo src={customerPhoto(c)} avatar alt={`Profile picture of ${c.full_name}`}/><Status value={c.account_status || "No login"}/></div>
      <div className="customer-name"><h3>{c.full_name}</h3><small>Customer #{c.id}{c.username ? ` · @${c.username}` : ""}</small></div>
      <div className="customer-contact"><p><Phone size={15} aria-hidden="true"/>{c.contact_number || "No contact number"}</p><p><MapPin size={15} aria-hidden="true"/>{c.address || "No address"}</p></div>
      <dl className="balance-block"><div><dt>Outstanding balance</dt><dd>{money(c.balance_cents)}</dd></div><div><dt>Credit limit</dt><dd>{c.limit_cents == null ? "Unlimited" : money(c.limit_cents)}</dd></div></dl>
      <dl className="customer-metrics"><div><dt>Active</dt><dd>{c.active_count || 0}</dd></div><div><dt>Completed</dt><dd>{c.completed_count || 0}</dd></div><div><dt>Overdue</dt><dd className={Number(c.overdue_count)>0 ? "attention" : ""}>{c.overdue_count || 0}</dd></div></dl>
      <div className="card-actions"><Button onClick={()=>onProfile(c)}>View profile <ArrowUpRight size={16}/></Button><Button secondary disabled={busy} onClick={()=>onEdit(c)}><Pencil size={15}/> Edit</Button></div>
    </article>)}</div>
    {!rows.length && <Empty icon={Users} title="No customers found" text={customers.length ? "Try another search or filter." : "Add a customer to start managing their account."}/>}
  </>;
}
export const canBorrowProduct = p => Boolean(p.available && p.eligible && Number(p.stock)>0);
const productStatus = p => !p.available ? "Unavailable" : Number(p.stock)<=0 ? "Out of stock" : "Available";
export function ProductCatalog({ products, admin, busy, onEdit, onStock, onAvailability, onQuickView, onBorrow }) {
  const [query,setQuery]=useState(""), [category,setCategory]=useState(""), [sort,setSort]=useState("name"), [availability,setAvailability]=useState("all");
  const categories=[...new Set(products.map(p=>p.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  const rows=products.filter(p=>[p.name,p.category,p.description].some(v=>includes(v,query)) && (category==="" || p.category===category) && (availability==="all" || (availability==="available" ? canBorrowProduct(p) : !canBorrowProduct(p)))).sort((a,b)=>sort==="low" ? Number(a.price_cents)-Number(b.price_cents) : sort==="high" ? Number(b.price_cents)-Number(a.price_cents) : String(a.name).localeCompare(String(b.name)));
  return <>
    {admin && <div className="directory-summary"><div><Package size={19}/><span>Catalog products</span><strong>{products.length}</strong></div><div><Layers size={19}/><span>Units in stock</span><strong>{products.reduce((sum,p)=>sum+Number(p.stock||0),0)}</strong></div><div><span>Available for credit</span><strong>{products.filter(canBorrowProduct).length}</strong></div></div>}
    {!admin && <div className="catalog-banner"><div className="eyebrow">SHOP WITH FLEXIBILITY</div><h3>Find what you need, at your pace.</h3><p>Browse products and preview a repayment plan before submitting a borrowing request.</p></div>}
    <div className="catalog-toolbar"><SearchBox value={query} change={setQuery} placeholder="Search products"/><Select label="Category" value={category} onChange={e=>setCategory(e.target.value)}><option value="">All categories</option>{categories.map(c=><option key={c}>{c}</option>)}</Select><Select label="Credit availability" value={availability} onChange={e=>setAvailability(e.target.value)}><option value="all">All products</option><option value="available">Ready to borrow</option><option value="unavailable">Not ready to borrow</option></Select><Select label="Sort by" value={sort} onChange={e=>setSort(e.target.value)}><option value="name">Name A–Z</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></Select></div>
    <p className="result-count" role="status">{rows.length} of {products.length} products</p>
    <div className="product-grid">{rows.map(p=><article className="catalog-card" key={p.id}>
      <div className="catalog-media"><Photo src={productPhoto(p)} alt={p.name}/><div className="media-status"><Status value={productStatus(p)}/></div></div>
      <div className="catalog-card-body"><div className="eyebrow">{p.category || "Uncategorized"}</div><h3>{p.name}</h3><p className="catalog-description">{p.description || "No description provided."}</p><div className="catalog-price">{money(p.price_cents)}<small>Principal price</small></div><div className="product-meta"><span>{Number(p.stock)} in stock</span><span>{p.eligible ? "Credit eligible" : "Not credit eligible"}</span></div>
      {admin ? <div className="card-actions product-actions"><Button onClick={()=>onEdit(p)} disabled={busy}><Pencil size={15}/> Edit</Button><Button secondary onClick={()=>onStock(p)} disabled={busy}><Layers size={15}/> Stock</Button><Button secondary onClick={()=>onAvailability(p)} disabled={busy} aria-label={`${p.available ? "Remove" : "Restore"} ${p.name} ${p.available ? "from" : "to"} catalog`}>{p.available ? <Archive size={15}/> : <RotateCcw size={15}/>} {p.available ? "Remove" : "Restore"}</Button></div> : <div className="card-actions"><Button disabled={busy || !canBorrowProduct(p)} onClick={()=>onBorrow(p)}><Plus size={16}/> Request on credit</Button><Button secondary onClick={()=>onQuickView(p)}><Eye size={16}/> Details</Button></div>}
      </div>
    </article>)}</div>
    {!rows.length && <Empty icon={Package} title="No products found" text={products.length ? "Try another category or search." : "Products will appear here when available."}/>}
  </>;
}
export function ProductQuickView({ product:p, busy, onBorrow }) {
  return <div className="quick-view"><div className="catalog-media"><Photo src={productPhoto(p)} alt={p.name}/></div><div className="eyebrow">{p.category}</div><h3>{p.name}</h3><Status value={productStatus(p)}/><p>{p.description || "No description provided."}</p><div className="catalog-price">{money(p.price_cents)}</div><p>{p.stock} in stock · {p.eligible ? "Credit eligible" : "Not credit eligible"}</p><p className="hint">Your repayment term and interest will be calculated by the existing borrowing form. All requests require administrator approval.</p><Button disabled={busy || !canBorrowProduct(p)} onClick={()=>onBorrow(p)}>Request on credit <ArrowUpRight size={16}/></Button></div>;
}
