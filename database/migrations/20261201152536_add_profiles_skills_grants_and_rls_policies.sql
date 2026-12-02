-- 1. GRANT hak akses minimal untuk role authenticated (dilindungi oleh RLS)
GRANT SELECT, INSERT, UPDATE ON TABLE public.profiles TO authenticated;
GRANT SELECT ON TABLE public.skills TO authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.profile_skills TO authenticated;

-- 2. RLS Policies: public.profiles
CREATE POLICY "Authenticated users can view all profiles"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Users can insert their own profile"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = id);

CREATE POLICY "Users can update their own profile"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id);

-- 3. RLS Policies: public.skills
CREATE POLICY "Authenticated users can view skills"
  ON public.skills
  FOR SELECT
  TO authenticated
  USING (true);

-- 4. RLS Policies: public.profile_skills
CREATE POLICY "Authenticated users can view profile skills"
  ON public.profile_skills
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Users can add skills to their own profile"
  ON public.profile_skills
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = profile_id);

CREATE POLICY "Users can delete skills from their own profile"
  ON public.profile_skills
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = profile_id);
