'use client';

import {useState} from 'react';
import Link from 'next/link';
import {Search, ArrowUpRight} from 'lucide-react';
import {categories, tools, type Category} from '@/lib/catalog';
import {Icon} from './Icons';

const colors = {Image: 'violet', Text: 'green', Developer: 'blue', SEO: 'orange', Keyword: 'blue', Business: 'pink'};

export default function ToolDirectory({compact = false, category}: {compact?: boolean; category?: Category}) {
  const [filter, setFilter] = useState<Category | 'All'>('All');
  const [query, setQuery] = useState('');
  const selected = category ?? filter;
  const search = query.toLowerCase().trim();
  const filtered = tools.filter(tool => (selected === 'All' || tool.category === selected)
    && [tool.name, tool.description, tool.category, ...(tool.aliases ?? [])].join(' ').toLowerCase().includes(search));
  const shown = compact && selected === 'All' && !search ? filtered.slice(0, 9) : filtered;

  return <div>
    <div className="directory-controls">
      {!category && <div className="tabs" aria-label="Filter categories">
        {categories.map(item => <button key={item} className={selected === item ? 'tab active' : 'tab'}
          aria-pressed={selected === item} onClick={() => setFilter(item)}>{item === 'All' ? 'All tools' : item}</button>)}
      </div>}
      <label className="search"><Search size={18}/><input aria-label="Search tools" value={query}
        onChange={event => setQuery(event.target.value)} placeholder="Search tools…"/></label>
    </div>
    <div className="tool-grid">
      {shown.map(tool => <Link href={'/tools/' + tool.slug} className="tool-card" key={tool.slug}>
        <div className="card-top"><span className={'tool-icon ' + colors[tool.category]}><Icon name={tool.icon} size={21}/></span>
          <ArrowUpRight className="card-arrow" size={17}/></div>
        <div><span className="category-label">{tool.category}</span><h3>{tool.name}</h3><p>{tool.description}</p></div>
      </Link>)}
    </div>
    {shown.length === 0 && <div className="empty">No matching tools. Try another search or category.</div>}
    {compact && shown.length < filtered.length && <div className="center mt-8">
      <Link className="button secondary" href="/tools">View all {tools.length} tools <ArrowUpRight size={16}/></Link>
    </div>}
  </div>;
}
