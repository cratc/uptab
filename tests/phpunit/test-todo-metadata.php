<?php
class Uptab_Nav_Todo_Metadata_Test extends Uptab_Nav_Test_Case {
	public function test_todo_fields_survive_export_restore_and_invalid_date_cannot_overwrite() {
		$user=self::factory()->user->create(); $page=Uptab_Nav_Store::ensure_default_page($user);
		$item=Uptab_Nav_Store::add_item($user,array('page_id'=>$page,'kind'=>'widget','title'=>'Notes','payload'=>array('widget_type'=>'note')));
		$n=Uptab_Nav_Notes::add_note($user,array('item_id'=>$item['id'],'type'=>'todo','category'=>'工作','due_date'=>'2026-10-30','archived'=>true));
		$this->assertFalse(is_wp_error($n)); $this->assertSame('2026-10-30',$n['due_date']);
		$this->assertTrue(is_wp_error(Uptab_Nav_Notes::update_note($user,$n['id'],array('due_date'=>'2026-02-30'))));
		$data=Uptab_Nav_Store::export_data($user); $this->assertSame('工作',$data['notes'][0]['category']);
		Uptab_Nav_Store::import_data($user,$data); $items=Uptab_Nav_Store::items($user); $notes=Uptab_Nav_Notes::notes($user,$items[0]['id']);
		$this->assertTrue($notes[0]['archived']); $this->assertSame('2026-10-30',$notes[0]['due_date']);
	}
}
