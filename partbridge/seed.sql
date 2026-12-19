-- DEMONSTRATION DATA (all names prefixed [DEMO]). Register a supplier account first, then run this.
do $$ declare sp uuid; sid uuid; pid uuid; r record; begin
select id into sp from profiles where role='supplier' order by created_at limit 1;
if sp is null then raise exception 'Register a supplier account first'; end if;
insert into suppliers(owner_id,name,area,phone,whatsapp,verified) values(sp,'[DEMO] Hingna Bearings & Drives','Hingna MIDC','+910000000000','+910000000000',true) returning id into sid;
for r in select * from (values
 ('Deep groove ball bearing','6205-2RS','SKF','Bearings',12,350,'new'::part_condition),
 ('Spherical roller bearing','22212 E','FAG','Bearings',2,4200,'refurbished'::part_condition),
 ('Inductive proximity sensor','LJ12A3-4-Z','Autonics','Sensors',6,780,'new'::part_condition),
 ('V-belt B-68','B68','Gates','Belts',20,420,'new'::part_condition),
 ('Hydraulic solenoid valve','DSG-02-3C2','Yuken','Hydraulic components',1,9500,'used'::part_condition)
) as t(n,pn,b,c,qty,pr,cond) loop
 insert into spare_parts(supplier_id,name,part_number,brand,category,specifications) values(sid,'[DEMO] '||r.n,r.pn,r.b,r.c,'Demonstration data. Specs not verified.') returning id into pid;
 insert into inventory(part_id,quantity,price,condition,status) values(pid,r.qty,r.pr,r.cond,case when r.qty<=2 then 'limited'::stock_status else 'available'::stock_status end);
end loop; end $$;
