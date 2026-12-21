import { useState, useEffect } from 'react';
import { getActiveContract } from '@/lib/contract';
import { Category } from '@/types/category';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

// Streams hidden from tabs/pickers. Jobs and linked-trade scanning are kept intact.
export const HIDDEN_CATEGORY_SLUGS = new Set(['insulation','roofing','bannisters','roof-cl','voids','flooring','firedoor']);

export const useCategories = () => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  const loadCategories = async () => {
    try {
      setIsLoading(true);
      const { data, error } = await supabase
        .from('categories')
        .select('*')
        .eq('contract', getActiveContract())
        .order('sort_order', { ascending: true });

      if (error) throw error;

      const fixedOrder: Record<string, number> = {
        'dm-jobs': 0,
        'a--a': 1,
        'a-a': 1,
        fans: 2,
        insulation: 3,
        roofing: 4,
      };

      setCategories((data || []).map(cat => ({
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        contract: cat.contract,
        allowsSubJobs: !!(cat as any).allows_sub_jobs,
        color: cat.color || '#3B82F6',
        sortOrder: cat.sort_order,
        createdAt: new Date(cat.created_at)
      })).sort((a, b) => {
        const aOrder = fixedOrder[a.slug] ?? 1000 + a.sortOrder;
        const bOrder = fixedOrder[b.slug] ?? 1000 + b.sortOrder;
        return aOrder - bOrder || a.name.localeCompare(b.name);
      }));
    } catch (error) {
      console.error('Error loading categories:', error);
      toast({
        title: "Error",
        description: "Failed to load categories",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadCategories();

    const channel = supabase
      .channel(`categories-changes-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'categories' },
        () => loadCategories()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const addCategory = async (name: string, color: string = '#3B82F6', allowsSubJobs = false) => {
    // Check if category with this name already exists locally
    const existingCategory = categories.find(
      c => c.name.toLowerCase() === name.toLowerCase()
    );
    if (existingCategory) {
      toast({ 
        title: "Category already exists", 
        description: `"${existingCategory.name}" is already in your categories list.`,
        variant: "destructive" 
      });
      return null;
    }

    const slug = name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    const maxOrder = Math.max(...categories.map(c => c.sortOrder), -1);
    
    const { data, error } = await supabase
      .from('categories')
      .insert({ name, slug, color, sort_order: maxOrder + 1, contract: getActiveContract(), allows_sub_jobs: allowsSubJobs } as any)
      .select()
      .single();

    if (error) {
      if (error.code === '23505') {
        // Refresh categories to sync with database
        await loadCategories();
        toast({ 
          title: "Category already exists", 
          description: `A category with this name already exists. The list has been refreshed.`,
          variant: "destructive" 
        });
      } else {
        throw error;
      }
      return null;
    }

    return data;
  };

  const updateCategory = async (id: string, updates: { name?: string; color?: string; allowsSubJobs?: boolean }) => {
    const updateData: any = {};
    if (updates.name) {
      updateData.name = updates.name;
      updateData.slug = updates.name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    }
    if (updates.color) updateData.color = updates.color;
    if (updates.allowsSubJobs !== undefined) updateData.allows_sub_jobs = updates.allowsSubJobs;

    const { error } = await supabase
      .from('categories')
      .update(updateData)
      .eq('id', id);

    if (error) throw error;
  };

  const deleteCategory = async (id: string) => {
    const { error } = await supabase
      .from('categories')
      .delete()
      .eq('id', id);

    if (error) throw error;
  };

  const visibleCategories = categories.filter(c => !HIDDEN_CATEGORY_SLUGS.has(c.slug));

  return {
    categories: visibleCategories,
    allCategories: categories,
    isLoading,
    addCategory,
    updateCategory,
    deleteCategory,
    refreshCategories: loadCategories
  };
};
